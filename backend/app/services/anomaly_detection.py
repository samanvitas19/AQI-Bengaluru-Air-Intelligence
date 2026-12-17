"""Statistical pollution-spike / anomaly detection service (RQ4)."""

import json
import uuid
from typing import Any, Dict, List, Optional

import numpy as np
import pandas as pd

from app.database.db import get_connection, utc_now_iso
from app.services.dataset_loader import load_dataset_dataframe

ALLOWED_ANOMALY_TARGETS = ["PM2.5", "PM10", "AQI"]


def detect_anomalies(
    dataset_id: Optional[str] = None,
    target: str = "PM2.5",
    method: str = "iqr",
    iqr_multiplier: float = 1.5,
    z_threshold: float = 3.0,
    station: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    save_run: bool = True,
) -> Dict[str, Any]:
    if target not in ALLOWED_ANOMALY_TARGETS:
        target = "PM2.5"
    if method not in ("iqr", "zscore"):
        method = "iqr"

    df, record, source_layer = load_dataset_dataframe(
        dataset_id=dataset_id, station=station, start_date=start_date, end_date=end_date
    )

    work = df.dropna(subset=[target]).copy()
    if work.empty or len(work) < 5:
        return {
            "dataset_id": record["id"],
            "is_demo": bool(record["is_demo"]),
            "source_layer": source_layer,
            "empty": True,
            "message": f"Insufficient '{target}' observations (need at least 5) for statistical anomaly detection.",
            "target": target,
            "method": method,
            "total_checked": int(len(work)),
            "anomalies_count": 0,
            "anomaly_pct": 0.0,
            "anomalies": [],
            "station_breakdown": [],
            "timeline_series": [],
            "disclaimer": "Statistical anomalies indicate unusually high values relative to the dataset distribution and are not automatically regulatory exceedances.",
        }

    vals = work[target].astype(float)
    q1 = float(vals.quantile(0.25))
    q3 = float(vals.quantile(0.75))
    iqr = max(q3 - q1, 1e-6)
    mean_val = float(vals.mean())
    std_val = float(vals.std()) if len(vals) > 1 else 0.0

    if method == "iqr":
        upper_threshold = q3 + iqr_multiplier * iqr
        spread = iqr
        method_label = f"Interquartile Range (IQR x {iqr_multiplier})"
    else:
        safe_std = max(std_val, 1e-6)
        upper_threshold = mean_val + z_threshold * safe_std
        spread = safe_std
        method_label = f"Z-Score (z > {z_threshold})"

    is_anomaly = vals > upper_threshold
    work["is_anomaly"] = is_anomaly
    work["score"] = (
        (vals - q3) / iqr if method == "iqr" else (vals - mean_val) / max(std_val, 1e-6)
    )

    def _classify_severity(v: float) -> str:
        excess = v - upper_threshold
        if excess <= 0.5 * spread:
            return "Moderate Spike"
        if excess <= 1.5 * spread:
            return "High Spike"
        return "Extreme Spike"

    anom_df = work[work["is_anomaly"]].copy()
    anom_df["severity"] = anom_df[target].map(_classify_severity)
    anom_df = anom_df.sort_values(target, ascending=False)

    total_checked = int(len(work))
    anomalies_count = int(len(anom_df))
    anomaly_pct = round(anomalies_count / max(total_checked, 1) * 100.0, 2)

    # Station breakdown
    station_stats = (
        work.groupby("Station", as_index=False)
        .agg(total=("Timestamp", "count"), anomalies=("is_anomaly", "sum"))
        .sort_values("anomalies", ascending=False)
    )
    station_stats["anomaly_pct"] = (
        station_stats["anomalies"] / station_stats["total"].clip(lower=1) * 100.0
    ).round(2)

    # Timeline series: keep up to 400 evenly spaced normal points + ALL anomalous points (up to 300)
    normal_df = work[~work["is_anomaly"]]
    if len(normal_df) > 350:
        idx = np.linspace(0, len(normal_df) - 1, 350, dtype=int)
        normal_sample = normal_df.iloc[idx]
    else:
        normal_sample = normal_df

    anom_sample = anom_df.head(300)
    combined_chart = pd.concat([normal_sample, anom_sample]).sort_values("Timestamp")

    timeline_series = [
        {
            "timestamp": row["Timestamp"].strftime("%Y-%m-%d %H:%M"),
            "station": row["Station"],
            "value": round(float(row[target]), 2),
            "normal_value": None if row["is_anomaly"] else round(float(row[target]), 2),
            "anomaly_value": round(float(row[target]), 2) if row["is_anomaly"] else None,
            "is_anomaly": bool(row["is_anomaly"]),
            "threshold": round(upper_threshold, 2),
        }
        for _, row in combined_chart.iterrows()
    ]

    anomalies_list = [
        {
            "timestamp": row["Timestamp"].strftime("%Y-%m-%d %H:%M:%S"),
            "station": row["Station"],
            "pollutant": target,
            "value": round(float(row[target]), 2),
            "aqi": round(float(row["AQI"]), 2) if pd.notna(row.get("AQI")) else None,
            "threshold": round(upper_threshold, 2),
            "score": round(float(row["score"]), 2),
            "method": method_label,
            "severity": row["severity"],
        }
        for _, row in anom_df.head(500).iterrows()
    ]

    result = {
        "dataset_id": record["id"],
        "is_demo": bool(record["is_demo"]),
        "source_layer": source_layer,
        "empty": False,
        "target": target,
        "method": method,
        "method_label": method_label,
        "total_checked": total_checked,
        "anomalies_count": anomalies_count,
        "anomaly_pct": anomaly_pct,
        "threshold_upper": round(upper_threshold, 2),
        "stats": {
            "q1": round(q1, 2),
            "median": round(float(vals.median()), 2),
            "q3": round(q3, 2),
            "iqr": round(iqr, 2),
            "mean": round(mean_val, 2),
            "std": round(std_val, 2),
            "max": round(float(vals.max()), 2),
        },
        "station_breakdown": station_stats.to_dict(orient="records"),
        "timeline_series": timeline_series,
        "anomalies": anomalies_list,
        "disclaimer": (
            "Statistical anomalies identify observations that lie unusually far above the dataset's own distribution "
            "(via IQR or Z-score). They represent statistical pollution spikes and are not automatically regulatory standard exceedances."
        ),
    }

    if save_run:
        run_id = f"anom_{uuid.uuid4().hex[:10]}"
        with get_connection() as conn:
            conn.execute(
                """
                INSERT INTO anomaly_runs (
                    id, dataset_id, target, method, params_json,
                    total_checked, anomalies_count, anomaly_pct, result_json, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    run_id,
                    record["id"],
                    target,
                    method,
                    json.dumps({"iqr_multiplier": iqr_multiplier, "z_threshold": z_threshold, "station": station}),
                    total_checked,
                    anomalies_count,
                    anomaly_pct,
                    json.dumps({k: v for k, v in result.items() if k != "timeline_series"}),
                    utc_now_iso(),
                ),
            )
        result["run_id"] = run_id

    return result
