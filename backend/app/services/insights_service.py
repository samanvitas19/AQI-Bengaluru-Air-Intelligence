"""Automated analytical insights synthesizer across all 5 research questions."""

import json
from typing import Any, Dict, List, Optional

import pandas as pd

from app.services.anomaly_detection import detect_anomalies
from app.services.dataset_loader import load_dataset_dataframe
from app.services.forecasting import run_forecast
from app.services.pollutant_analysis import compute_pollutant_analysis
from app.services.spatial_analysis import compute_spatial_analysis
from app.services.temporal_analysis import compute_temporal_analysis


def compute_automated_insights(dataset_id: Optional[str] = None) -> Dict[str, Any]:
    df, record, source_layer = load_dataset_dataframe(dataset_id=dataset_id)

    if df.empty:
        return {
            "dataset_id": record["id"],
            "is_demo": bool(record["is_demo"]),
            "empty": True,
            "message": "Dataset has no valid observations.",
            "highlights": {},
            "research_questions": [],
        }

    spatial = compute_spatial_analysis(dataset_id=record["id"])
    temporal = compute_temporal_analysis(dataset_id=record["id"], metric="AQI")
    pollutants = compute_pollutant_analysis(dataset_id=record["id"])
    anomalies = detect_anomalies(dataset_id=record["id"], target="PM2.5", method="iqr", save_run=False)
    forecast = run_forecast(dataset_id=record["id"], target="PM2.5", horizon_hours=24, model_name="moving_average", save_run=False)

    rankings = spatial.get("station_rankings", [])
    most_polluted = rankings[0] if rankings else None
    least_polluted = rankings[-1] if rankings else None
    highest_pm25_st = max(rankings, key=lambda x: x.get("avg_pm25") or -1) if rankings else None

    anom_stations = anomalies.get("station_breakdown", [])
    most_anom_st = anom_stations[0] if anom_stations else None

    aqi_corrs = pollutants.get("aqi_correlations", [])
    top_corr = aqi_corrs[0] if aqi_corrs else None

    cleaning_report = (
        json.loads(record["cleaning_report_json"]) if record.get("cleaning_report_json") else None
    )

    highlights = {
        "dataset_name": record["name"],
        "is_demo": bool(record["is_demo"]),
        "source_layer": source_layer,
        "total_observations": int(len(df)),
        "total_stations": int(df["Station"].nunique()),
        "date_start": df["Timestamp"].min().strftime("%Y-%m-%d %H:%M"),
        "date_end": df["Timestamp"].max().strftime("%Y-%m-%d %H:%M"),
        "avg_aqi": round(float(df["AQI"].mean()), 2) if df["AQI"].notna().any() else None,
        "avg_pm25": round(float(df["PM2.5"].mean()), 2) if df["PM2.5"].notna().any() else None,
        "avg_pm10": round(float(df["PM10"].mean()), 2) if df["PM10"].notna().any() else None,
        "highest_aqi": round(float(df["AQI"].max()), 2) if df["AQI"].notna().any() else None,
        "most_polluted_station": most_polluted,
        "least_polluted_station": least_polluted,
        "highest_avg_pm25_station": highest_pm25_st,
        "most_common_anomaly_station": most_anom_st,
        "strongest_aqi_correlation": top_corr,
        "temporal_observations": temporal.get("observations", []),
        "anomaly_summary": {
            "target": anomalies.get("target"),
            "method": anomalies.get("method_label"),
            "anomalies_count": anomalies.get("anomalies_count", 0),
            "anomaly_pct": anomalies.get("anomaly_pct", 0.0),
            "threshold_upper": anomalies.get("threshold_upper"),
        },
        "forecast_summary": {
            "sufficient_data": forecast.get("sufficient_data", False),
            "target": forecast.get("target"),
            "model_label": forecast.get("model_label"),
            "metrics": forecast.get("metrics"),
            "horizon_hours": forecast.get("horizon_hours"),
        },
        "cleaning_summary": cleaning_report,
    }

    rq_answers: List[Dict[str, Any]] = [
        {
            "rq": "RQ1",
            "question": "How does air quality vary across different locations in Bengaluru?",
            "finding": (
                f"{most_polluted['Station']} had the highest mean AQI ({most_polluted['avg_aqi']}) and PM2.5 ({most_polluted['avg_pm25']} ug/m3), "
                f"whereas {least_polluted['Station']} had the lowest mean AQI ({least_polluted['avg_aqi']})."
                if most_polluted and least_polluted
                else "Insufficient station groups for comparison."
            ),
        },
        {
            "rq": "RQ2",
            "question": "How does air quality vary by hour, day and season?",
            "finding": " ".join(temporal.get("observations", [])) or "Temporal patterns computed across available timestamps.",
        },
        {
            "rq": "RQ3",
            "question": "Which pollutants contribute to poor AQI?",
            "finding": (
                f"{top_corr['pollutant']} exhibited the strongest linear Pearson correlation with AQI (r = {top_corr['correlation']}). "
                "Correlation quantifies co-variation and does not imply independent physical causation."
                if top_corr
                else "Insufficient pollutant pairs for correlation."
            ),
        },
        {
            "rq": "RQ4",
            "question": "Can abnormal pollution spikes be detected automatically?",
            "finding": (
                f"Using {anomalies.get('method_label', 'IQR')}, {anomalies.get('anomalies_count', 0)} statistical PM2.5 spikes "
                f"({anomalies.get('anomaly_pct', 0)}% of checked records) exceeded the upper threshold of {anomalies.get('threshold_upper')} ug/m3."
            ),
        },
        {
            "rq": "RQ5",
            "question": "Can future PM2.5 levels or AQI be forecasted?",
            "finding": (
                f"Evaluated on held-out observations, the {forecast.get('model_label')} achieved "
                f"MAE = {forecast['metrics']['mae']} and RMSE = {forecast['metrics']['rmse']} for PM2.5."
                if forecast.get("sufficient_data") and forecast.get("metrics")
                else forecast.get("message", "Forecasting requires sufficient continuous observations.")
            ),
        },
    ]

    return {
        "dataset_id": record["id"],
        "is_demo": bool(record["is_demo"]),
        "empty": False,
        "highlights": highlights,
        "research_questions": rq_answers,
        "spatial_rankings": rankings,
        "aqi_correlations": aqi_corrs,
        "temporal": temporal,
        "anomalies": anomalies,
        "forecast": forecast,
    }
