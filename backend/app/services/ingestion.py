"""Dataset ingestion, schema normalization, validation, and multi-file consolidation."""

import re
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import pandas as pd

from app.core.config import RAW_DIR
from app.core.logging_config import logger
from app.database.db import set_active_dataset, upsert_dataset

POLLUTANT_COLUMNS = ["PM2.5", "PM10", "NO2", "SO2", "O3", "AQI"]
STANDARD_COLUMNS = ["Timestamp", "Station"] + POLLUTANT_COLUMNS

COLUMN_ALIASES: Dict[str, str] = {
    "timestamp": "Timestamp",
    "time": "Timestamp",
    "datetime": "Timestamp",
    "date_time": "Timestamp",
    "date": "Timestamp",
    "from date": "Timestamp",
    "from_date": "Timestamp",
    "sampling date": "Timestamp",
    "last_updated": "Timestamp",
    "station": "Station",
    "station name": "Station",
    "station_name": "Station",
    "monitoring station": "Station",
    "location": "Station",
    "site": "Station",
    "pm2.5": "PM2.5",
    "pm25": "PM2.5",
    "pm2_5": "PM2.5",
    "pm 2.5": "PM2.5",
    "pm10": "PM10",
    "pm_10": "PM10",
    "pm 10": "PM10",
    "no2": "NO2",
    "no_2": "NO2",
    "so2": "SO2",
    "so_2": "SO2",
    "o3": "O3",
    "ozone": "O3",
    "aqi": "AQI",
    "aqi_value": "AQI",
    "air_quality_index": "AQI",
    "latitude": "Latitude",
    "lat": "Latitude",
    "longitude": "Longitude",
    "lon": "Longitude",
    "lng": "Longitude",
}

CANONICAL_STATIONS: Dict[str, str] = {
    "jayanagar": "Jayanagar",
    "jayanagar 5th block": "Jayanagar",
    "bapuji nagar": "Bapuji Nagar",
    "bapujinagar": "Bapuji Nagar",
    "btm layout": "BTM Layout",
    "btm": "BTM Layout",
    "hebbal": "Hebbal",
    "peenya": "Peenya",
    "central silk board": "Central Silk Board",
    "silk board": "Central Silk Board",
    "bwssb kadabesanahalli": "Kadabesanahalli",
    "kadabesanahalli": "Kadabesanahalli",
    "hombegowda nagar": "Hombegowda Nagar",
    "city railway station": "City Railway Station",
    "sanegurava halli": "Sanegurava Halli",
    "rvce-mailasandra": "RVCE-Mailasandra",
    "shivapura": "Shivapura",
    "jigani": "Jigani",
}


def normalize_station_name(value: Any) -> str:
    if pd.isna(value):
        return "Unknown"
    cleaned = re.sub(r"\s+", " ", str(value).strip())
    cleaned = cleaned.replace("_", " ").replace("-", " ")
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    key = cleaned.lower()
    if key in CANONICAL_STATIONS:
        return CANONICAL_STATIONS[key]
    return cleaned.title() if cleaned else "Unknown"


def standardize_columns(df: pd.DataFrame, fallback_station: Optional[str] = None) -> Tuple[pd.DataFrame, List[str]]:
    warnings: List[str] = []
    rename_map: Dict[str, str] = {}
    for col in df.columns:
        norm_key = re.sub(r"\s+", " ", str(col).strip().lower())
        if norm_key in COLUMN_ALIASES:
            target = COLUMN_ALIASES[norm_key]
            if target not in rename_map.values():
                rename_map[col] = target

    df = df.rename(columns=rename_map)

    if "Timestamp" not in df.columns:
        raise ValueError(
            "CSV must include a timestamp column (e.g. 'Timestamp', 'Date', 'Datetime', or 'From Date')."
        )

    if "Station" not in df.columns:
        station_guess = normalize_station_name(fallback_station) if fallback_station else "Bengaluru Station"
        df["Station"] = station_guess
        warnings.append(
            f"No 'Station' column detected; assigned station '{station_guess}' from filename."
        )

    available_pollutants = [c for c in POLLUTANT_COLUMNS if c in df.columns]
    if not available_pollutants:
        raise ValueError(
            "CSV must contain at least one pollutant or index column (PM2.5, PM10, NO2, SO2, O3, or AQI)."
        )

    for col in POLLUTANT_COLUMNS:
        if col not in df.columns:
            df[col] = np.nan
            warnings.append(f"Column '{col}' was missing and initialized as empty (NaN).")

    ordered = ["Timestamp", "Station"] + POLLUTANT_COLUMNS
    for opt in ["Latitude", "Longitude"]:
        if opt in df.columns:
            ordered.append(opt)

    return df[ordered].copy(), warnings


def compute_quality_report(df: pd.DataFrame) -> Dict[str, Any]:
    total_rows = int(len(df))
    parsed_ts = pd.to_datetime(df["Timestamp"], errors="coerce")
    invalid_ts = int(parsed_ts.isna().sum())

    missing_by_col = {col: int(df[col].isna().sum()) for col in df.columns}
    total_missing = int(sum(missing_by_col.values()))
    total_cells = max(total_rows * len(df.columns), 1)
    completeness_pct = round(100.0 * (1.0 - total_missing / total_cells), 2)

    dup_rows = int(df.duplicated().sum())
    key_dup_rows = int(df.duplicated(subset=["Timestamp", "Station"]).sum())

    raw_stations = df["Station"].dropna().astype(str).tolist()
    unique_raw = sorted(set(raw_stations))
    canonical_map = {s: normalize_station_name(s) for s in unique_raw}
    inconsistent_stations = [
        {"raw": raw, "canonical": canon}
        for raw, canon in canonical_map.items()
        if raw != canon
    ]

    station_counts = (
        df["Station"]
        .fillna("Unknown")
        .astype(str)
        .value_counts()
        .head(30)
        .to_dict()
    )

    dtypes = {col: str(df[col].dtype) for col in df.columns}
    numeric_issues: Dict[str, int] = {}
    for col in POLLUTANT_COLUMNS:
        if col in df.columns:
            numeric_vals = pd.to_numeric(df[col], errors="coerce")
            non_numeric = int(numeric_vals.isna().sum() - df[col].isna().sum())
            negative_cnt = int((numeric_vals < 0).sum())
            if non_numeric > 0 or negative_cnt > 0:
                numeric_issues[col] = non_numeric + negative_cnt

    valid_ts = parsed_ts.dropna()
    date_start = valid_ts.min().isoformat() if len(valid_ts) else None
    date_end = valid_ts.max().isoformat() if len(valid_ts) else None

    return {
        "row_count": total_rows,
        "column_count": len(df.columns),
        "columns": list(df.columns),
        "dtypes": dtypes,
        "missing_values": missing_by_col,
        "total_missing": total_missing,
        "completeness_pct": completeness_pct,
        "duplicate_rows": dup_rows,
        "timestamp_station_duplicates": key_dup_rows,
        "invalid_timestamps": invalid_ts,
        "inconsistent_stations": inconsistent_stations,
        "inconsistent_station_count": len(inconsistent_stations),
        "numeric_issues": numeric_issues,
        "station_distribution": station_counts,
        "unique_stations_count": len(set(canonical_map.values())),
        "date_start": date_start,
        "date_end": date_end,
    }


def ingest_csv_files(
    files: List[Tuple[str, bytes]],
    dataset_name: Optional[str] = None,
    is_demo: bool = False,
) -> Dict[str, Any]:
    """Read, validate, standardize, merge, and store one or more uploaded CSV files."""
    if not files:
        raise ValueError("No CSV files provided.")

    frames: List[pd.DataFrame] = []
    all_warnings: List[str] = []
    filenames: List[str] = []

    for fname, content in files:
        filenames.append(fname)
        try:
            df_part = pd.read_csv(pd.io.common.BytesIO(content))
        except Exception as exc:
            raise ValueError(f"Failed to parse CSV '{fname}': {exc}") from exc

        if df_part.empty:
            all_warnings.append(f"File '{fname}' had 0 data rows and was skipped.")
            continue

        stem = Path(fname).stem.replace("_", " ").replace("-", " ")
        std_df, part_warnings = standardize_columns(df_part, fallback_station=stem)
        frames.append(std_df)
        all_warnings.extend([f"[{fname}] {w}" for w in part_warnings])

    if not frames:
        raise ValueError("Uploaded CSV file(s) contain no valid rows.")

    merged = pd.concat(frames, ignore_index=True)
    for col in POLLUTANT_COLUMNS:
        merged[col] = pd.to_numeric(merged[col], errors="coerce")

    dataset_id = f"ds_{uuid.uuid4().hex[:10]}"
    raw_path = RAW_DIR / f"{dataset_id}_raw.csv"
    merged.to_csv(raw_path, index=False)

    quality = compute_quality_report(merged)
    name = dataset_name or (
        Path(filenames[0]).stem
        if len(filenames) == 1
        else f"Merged Bengaluru Dataset ({len(filenames)} files)"
    )

    record = {
        "id": dataset_id,
        "name": name,
        "source_type": "demo" if is_demo else ("multi_csv" if len(files) > 1 else "csv_upload"),
        "is_demo": is_demo,
        "is_active": True,
        "raw_path": str(raw_path),
        "cleaned_csv_path": None,
        "parquet_path": None,
        "original_rows": quality["row_count"],
        "cleaned_rows": 0,
        "stations_count": quality["unique_stations_count"],
        "date_start": quality["date_start"],
        "date_end": quality["date_end"],
        "status": "uploaded",
        "cleaning_report": None,
        "quality_report": quality,
    }
    upsert_dataset(record)
    set_active_dataset(dataset_id)
    logger.info("Ingested dataset %s (%d rows, is_demo=%s)", dataset_id, quality["row_count"], is_demo)

    return {
        "dataset_id": dataset_id,
        "name": name,
        "is_demo": is_demo,
        "original_rows": quality["row_count"],
        "columns": quality["columns"],
        "stations_detected": list(quality["station_distribution"].keys()),
        "warnings": all_warnings,
        "quality_report": quality,
    }
