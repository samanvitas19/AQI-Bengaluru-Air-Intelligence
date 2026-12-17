"""Sample / Demo dataset generator and CSV template helper.

NOTE: Any dataset generated here is strictly labeled DEMO DATA for testing and
demonstration purposes when real CPCB/KSPCB CSV files are not yet uploaded.
"""

from pathlib import Path
from typing import Dict
import numpy as np
import pandas as pd

from app.core.config import SAMPLE_DIR


DEMO_STATIONS: Dict[str, Dict[str, float]] = {
    "Peenya": {"pm25_base": 62.0, "pm10_base": 118.0, "no2_base": 44.0, "so2_base": 18.0, "o3_base": 36.0, "amp": 24.0},
    "Central Silk Board": {"pm25_base": 58.0, "pm10_base": 112.0, "no2_base": 48.0, "so2_base": 14.0, "o3_base": 38.0, "amp": 26.0},
    "Bapuji Nagar": {"pm25_base": 52.0, "pm10_base": 98.0, "no2_base": 39.0, "so2_base": 13.0, "o3_base": 35.0, "amp": 20.0},
    "BTM Layout": {"pm25_base": 46.0, "pm10_base": 88.0, "no2_base": 34.0, "so2_base": 11.0, "o3_base": 40.0, "amp": 18.0},
    "Hebbal": {"pm25_base": 42.0, "pm10_base": 82.0, "no2_base": 31.0, "so2_base": 10.0, "o3_base": 42.0, "amp": 16.0},
    "Jayanagar": {"pm25_base": 37.0, "pm10_base": 74.0, "no2_base": 28.0, "so2_base": 9.0, "o3_base": 44.0, "amp": 14.0},
}


def compute_cpcb_aqi_row(pm25: float, pm10: float, no2: float, so2: float, o3: float) -> float:
    """Compute Indian CPCB NAQI sub-index maximum across available pollutants."""
    def sub_index(val: float, bps):
        if pd.isna(val) or val < 0:
            return np.nan
        for c_lo, c_hi, i_lo, i_hi in bps:
            if c_lo <= val <= c_hi:
                return ((i_hi - i_lo) / (c_hi - c_lo)) * (val - c_lo) + i_lo
        return 500.0

    pm25_bp = [(0, 30, 0, 50), (30, 60, 51, 100), (60, 90, 101, 200), (90, 120, 201, 300), (120, 250, 301, 400), (250, 500, 401, 500)]
    pm10_bp = [(0, 50, 0, 50), (50, 100, 51, 100), (100, 250, 101, 200), (250, 350, 201, 300), (350, 430, 301, 400), (430, 600, 401, 500)]
    no2_bp = [(0, 40, 0, 50), (40, 80, 51, 100), (80, 180, 101, 200), (180, 280, 201, 300), (280, 400, 301, 400), (400, 800, 401, 500)]
    so2_bp = [(0, 40, 0, 50), (40, 80, 51, 100), (80, 380, 101, 200), (380, 800, 201, 300), (800, 1600, 301, 400), (1600, 2400, 401, 500)]
    o3_bp = [(0, 50, 0, 50), (50, 100, 51, 100), (100, 168, 101, 200), (168, 208, 201, 300), (208, 748, 301, 400), (748, 1000, 401, 500)]

    subs = [
        sub_index(pm25, pm25_bp),
        sub_index(pm10, pm10_bp),
        sub_index(no2, no2_bp),
        sub_index(so2, so2_bp),
        sub_index(o3, o3_bp),
    ]
    valid = [s for s in subs if not pd.isna(s)]
    return round(float(max(valid)), 1) if valid else np.nan


def generate_demo_dataset(output_path: Path | None = None) -> Path:
    """Create a realistic synthetic DEMO dataset for testing the Bengaluru BDA pipeline."""
    target = output_path or (SAMPLE_DIR / "bengaluru_demo_air_quality.csv")
    rng = np.random.default_rng(42)

    # 90 days of hourly observations (~12,960 rows across 6 stations)
    timestamps = pd.date_range("2025-11-01 00:00:00", periods=90 * 24, freq="h")
    hours = timestamps.hour.to_numpy()
    dow = timestamps.dayofweek.to_numpy()
    day_idx = np.arange(len(timestamps)) / 24.0

    # Diurnal traffic wave: morning peak ~9am, evening peak ~8pm, afternoon dip
    diurnal = (
        0.55 * np.exp(-0.5 * ((hours - 9.0) / 2.3) ** 2)
        + 0.75 * np.exp(-0.5 * ((hours - 20.5) / 2.6) ** 2)
        - 0.25 * np.exp(-0.5 * ((hours - 14.5) / 2.0) ** 2)
    )
    weekend_factor = np.where(dow >= 5, 0.88, 1.04)
    # Winter/post-monsoon drift across 90 days
    seasonal_wave = 1.0 + 0.18 * np.sin(2 * np.pi * day_idx / 90.0)

    frames = []
    for station, cfg in DEMO_STATIONS.items():
        n = len(timestamps)
        noise_pm25 = rng.normal(0, 5.5, n)
        pm25 = (cfg["pm25_base"] + cfg["amp"] * diurnal) * weekend_factor * seasonal_wave + noise_pm25

        # Inject a few realistic pollution spike episodes
        spike_indices = rng.choice(n, size=14, replace=False)
        for idx in spike_indices:
            pm25[idx : min(idx + 3, n)] += rng.uniform(55.0, 115.0)

        pm25 = np.clip(pm25, 8.0, 320.0)
        pm10 = np.clip(pm25 * rng.uniform(1.65, 2.05, n) + rng.normal(6, 8, n), 15.0, 460.0)
        no2 = np.clip(cfg["no2_base"] * (0.85 + 0.55 * diurnal) * weekend_factor + rng.normal(0, 4.5, n), 6.0, 190.0)
        so2 = np.clip(cfg["so2_base"] * (0.9 + 0.25 * diurnal) + rng.normal(0, 2.2, n), 2.0, 95.0)
        # Ozone peaks in afternoon sunlight
        o3_diurnal = np.exp(-0.5 * ((hours - 14.0) / 3.0) ** 2)
        o3 = np.clip(cfg["o3_base"] * (0.55 + 0.85 * o3_diurnal) + rng.normal(0, 5.0, n), 5.0, 175.0)

        aqi = [
            compute_cpcb_aqi_row(p25, p10, n2, s2, o)
            for p25, p10, n2, s2, o in zip(pm25, pm10, no2, so2, o3)
        ]

        df_s = pd.DataFrame(
            {
                "Timestamp": timestamps.strftime("%Y-%m-%d %H:%M:%S"),
                "Station": station,
                "PM2.5": np.round(pm25, 2),
                "PM10": np.round(pm10, 2),
                "NO2": np.round(no2, 2),
                "SO2": np.round(so2, 2),
                "O3": np.round(o3, 2),
                "AQI": aqi,
            }
        )
        frames.append(df_s)

    df = pd.concat(frames, ignore_index=True)

    # Inject small realistic imperfections so cleaning pipeline has measurable work to do
    for col in ["PM2.5", "PM10", "NO2", "SO2", "O3", "AQI"]:
        miss_idx = rng.choice(len(df), size=int(len(df) * 0.015), replace=False)
        df.loc[miss_idx, col] = np.nan

    # Inject a few inconsistent station name casings
    df.loc[df.sample(frac=0.005, random_state=7).index, "Station"] = "btm layout "
    df.loc[df.sample(frac=0.004, random_state=8).index, "Station"] = "peenya"

    # Inject ~60 duplicate rows
    dups = df.sample(n=60, random_state=99)
    df = pd.concat([df, dups], ignore_index=True)

    target.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(target, index=False)
    return target


def generate_csv_template(output_path: Path | None = None) -> Path:
    """Create a clean sample CSV template showing expected headers and formatting."""
    target = output_path or (SAMPLE_DIR / "bengaluru_aq_template.csv")
    template = pd.DataFrame(
        [
            {
                "Timestamp": "2025-01-15 08:00:00",
                "Station": "Jayanagar",
                "PM2.5": 41.2,
                "PM10": 78.5,
                "NO2": 32.4,
                "SO2": 10.1,
                "O3": 36.8,
                "AQI": 82.0,
            },
            {
                "Timestamp": "2025-01-15 09:00:00",
                "Station": "BTM Layout",
                "PM2.5": 54.0,
                "PM10": 96.3,
                "NO2": 39.8,
                "SO2": 12.4,
                "O3": 34.1,
                "AQI": 96.0,
            },
            {
                "Timestamp": "2025-01-15 10:00:00",
                "Station": "Peenya",
                "PM2.5": 72.5,
                "PM10": 134.0,
                "NO2": 48.6,
                "SO2": 19.2,
                "O3": 31.5,
                "AQI": 141.0,
            },
        ]
    )
    target.parent.mkdir(parents=True, exist_ok=True)
    template.to_csv(target, index=False)
    return target
