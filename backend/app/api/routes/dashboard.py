"""Overview dashboard API route."""

import json
from typing import Optional

import pandas as pd
from fastapi import APIRouter, HTTPException

from app.services.anomaly_detection import detect_anomalies
from app.services.dataset_loader import load_dataset_dataframe

router = APIRouter(prefix="/dashboard", tags=["Overview Dashboard"])


@router.get("/overview")
def dashboard_overview(
    dataset_id: Optional[str] = None,
    station: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    pollutant: str = "AQI",
):
    try:
        df, record, source_layer = load_dataset_dataframe(
            dataset_id=dataset_id, station=station, start_date=start_date, end_date=end_date
        )
    except ValueError:
        return {"has_dataset": False, "message": "No dataset loaded yet."}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc

    if pollutant not in ("AQI", "PM2.5", "PM10", "NO2", "SO2", "O3"):
        pollutant = "AQI"

    if df.empty:
        return {
            "has_dataset": True,
            "empty": True,
            "dataset_id": record["id"],
            "dataset_name": record["name"],
            "is_demo": bool(record["is_demo"]),
            "source_layer": source_layer,
            "message": "No observations match the selected filters.",
        }

    total_obs = int(len(df))
    total_stations = int(df["Station"].nunique())
    avg_pm25 = round(float(df["PM2.5"].mean()), 2) if df["PM2.5"].notna().any() else None
    avg_pm10 = round(float(df["PM10"].mean()), 2) if df["PM10"].notna().any() else None
    avg_aqi = round(float(df["AQI"].mean()), 2) if df["AQI"].notna().any() else None
    highest_aqi = round(float(df["AQI"].max()), 2) if df["AQI"].notna().any() else None

    date_start = df["Timestamp"].min().strftime("%Y-%m-%d %H:%M")
    date_end = df["Timestamp"].max().strftime("%Y-%m-%d %H:%M")

    value_cols = [c for c in ["PM2.5", "PM10", "NO2", "SO2", "O3", "AQI"] if c in df.columns]
    total_cells = max(len(df) * len(value_cols), 1)
    non_null_cells = int(df[value_cols].notna().sum().sum())
    completeness_pct = round(non_null_cells / total_cells * 100.0, 2)

    # Daily AQI & PM2.5 trend
    df["date"] = df["Timestamp"].dt.strftime("%Y-%m-%d")
    daily_trend = (
        df.groupby("date", as_index=False)
        .agg(
            aqi=("AQI", "mean"),
            pm25=("PM2.5", "mean"),
            pm10=("PM10", "mean"),
            selected=("AQI" if pollutant == "AQI" else pollutant, "mean"),
        )
        .sort_values("date")
        .round(2)
    )

    station_comparison = (
        df.groupby("Station", as_index=False)
        .agg(
            avg_aqi=("AQI", "mean"),
            avg_pm25=("PM2.5", "mean"),
            avg_pm10=("PM10", "mean"),
            observations=("Timestamp", "count"),
        )
        .sort_values("avg_aqi", ascending=False)
        .round(2)
    )

    pollutant_averages = [
        {
            "pollutant": col,
            "average": round(float(df[col].mean()), 2) if df[col].notna().any() else 0.0,
            "max": round(float(df[col].max()), 2) if df[col].notna().any() else 0.0,
        }
        for col in ["PM2.5", "PM10", "NO2", "SO2", "O3"]
    ]

    # Recent detected anomalies (top 8 latest spikes using IQR without persisting to history)
    anom = detect_anomalies(
        dataset_id=record["id"],
        target="PM2.5" if pollutant == "AQI" else (pollutant if pollutant in ("PM2.5", "PM10", "AQI") else "PM2.5"),
        method="iqr",
        station=station,
        start_date=start_date,
        end_date=end_date,
        save_run=False,
    )
    recent_anomalies = sorted(
        anom.get("anomalies", []), key=lambda x: x["timestamp"], reverse=True
    )[:8]

    quality = json.loads(record["quality_report_json"]) if record.get("quality_report_json") else {}

    return {
        "has_dataset": True,
        "empty": False,
        "dataset_id": record["id"],
        "dataset_name": record["name"],
        "is_demo": bool(record["is_demo"]),
        "status": record["status"],
        "source_layer": source_layer,
        "selected_pollutant": pollutant,
        "kpis": {
            "total_stations": total_stations,
            "total_observations": total_obs,
            "avg_pm25": avg_pm25,
            "avg_pm10": avg_pm10,
            "avg_aqi": avg_aqi,
            "highest_aqi": highest_aqi,
            "date_start": date_start,
            "date_end": date_end,
            "completeness_pct": completeness_pct,
        },
        "trends": daily_trend.where(pd.notna(daily_trend), None).to_dict(orient="records"),
        "station_comparison": station_comparison.where(pd.notna(station_comparison), None).to_dict(orient="records"),
        "pollutant_distribution": pollutant_averages,
        "recent_anomalies": {
            "target": anom.get("target"),
            "total_anomalies": anom.get("anomalies_count", 0),
            "anomaly_pct": anom.get("anomaly_pct", 0.0),
            "threshold_upper": anom.get("threshold_upper"),
            "items": recent_anomalies,
        },
        "dataset_summary": {
            "original_rows": record.get("original_rows", total_obs),
            "cleaned_rows": record.get("cleaned_rows", total_obs),
            "duplicate_rows_raw": quality.get("duplicate_rows", 0),
            "missing_raw": quality.get("total_missing", 0),
        },
    }
