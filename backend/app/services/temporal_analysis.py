"""Temporal air quality analysis service (RQ2)."""

from typing import Any, Dict, List, Optional

import numpy as np
import pandas as pd

from app.services.dataset_loader import load_dataset_dataframe

ALLOWED_METRICS = ["AQI", "PM2.5", "PM10", "NO2", "SO2", "O3"]


def _month_to_season(month: int) -> str:
    if month in (12, 1, 2):
        return "Winter (Dec-Feb)"
    if month in (3, 4, 5):
        return "Summer (Mar-May)"
    if month in (6, 7, 8, 9):
        return "Monsoon (Jun-Sep)"
    return "Post-Monsoon (Oct-Nov)"


def compute_temporal_analysis(
    dataset_id: Optional[str] = None,
    metric: str = "AQI",
    station: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
) -> Dict[str, Any]:
    if metric not in ALLOWED_METRICS:
        metric = "AQI"

    df, record, source_layer = load_dataset_dataframe(
        dataset_id=dataset_id, station=station, start_date=start_date, end_date=end_date
    )

    if df.empty or df[metric].dropna().empty:
        return {
            "dataset_id": record["id"],
            "is_demo": bool(record["is_demo"]),
            "metric": metric,
            "source_layer": source_layer,
            "empty": True,
            "message": f"No valid '{metric}' observations match the current filters.",
            "hourly_variation": [],
            "daily_trend": [],
            "weekly_trend": [],
            "monthly_trend": [],
            "seasonal_trend": [],
            "hour_of_day": [],
            "weekday_vs_weekend": [],
            "day_of_week_trend": [],
            "observations": [],
        }

    work = df.dropna(subset=[metric]).copy()
    work["hour"] = work["Timestamp"].dt.hour
    work["date"] = work["Timestamp"].dt.strftime("%Y-%m-%d")
    work["hour_bucket"] = work["Timestamp"].dt.strftime("%Y-%m-%d %H:00")
    work["week"] = work["Timestamp"].dt.strftime("%Y-W%V")
    work["month"] = work["Timestamp"].dt.strftime("%Y-%m")
    work["season"] = work["Timestamp"].dt.month.map(_month_to_season)
    work["dow_num"] = work["Timestamp"].dt.dayofweek
    work["day_name"] = work["Timestamp"].dt.day_name()
    work["day_type"] = np.where(work["dow_num"] >= 5, "Weekend", "Weekday")

    # Recent hourly variation (latest 168 hourly buckets so chart stays crisp)
    hourly_df = (
        work.groupby("hour_bucket", as_index=False)[metric]
        .agg(value="mean", min_val="min", max_val="max", count="count")
        .sort_values("hour_bucket")
        .tail(168)
        .round(2)
    )

    daily_df = (
        work.groupby("date", as_index=False)[metric]
        .agg(value="mean", min_val="min", max_val="max", count="count")
        .sort_values("date")
        .round(2)
    )

    weekly_df = (
        work.groupby("week", as_index=False)[metric]
        .agg(value="mean", min_val="min", max_val="max", count="count")
        .sort_values("week")
        .round(2)
    )

    monthly_df = (
        work.groupby("month", as_index=False)[metric]
        .agg(value="mean", min_val="min", max_val="max", count="count")
        .sort_values("month")
        .round(2)
    )

    season_order = [
        "Winter (Dec-Feb)",
        "Summer (Mar-May)",
        "Monsoon (Jun-Sep)",
        "Post-Monsoon (Oct-Nov)",
    ]
    seasonal_df = (
        work.groupby("season", as_index=False)[metric]
        .agg(value="mean", median_val="median", min_val="min", max_val="max", count="count")
        .round(2)
    )
    seasonal_df["sort_idx"] = seasonal_df["season"].map(
        {s: i for i, s in enumerate(season_order)}
    )
    seasonal_df = seasonal_df.sort_values("sort_idx").drop(columns=["sort_idx"])

    hod_df = (
        work.groupby("hour", as_index=False)[metric]
        .agg(value="mean", median_val="median", count="count")
        .sort_values("hour")
        .round(2)
    )
    hod_df["hour_label"] = hod_df["hour"].map(lambda h: f"{int(h):02d}:00")

    wvw_df = (
        work.groupby("day_type", as_index=False)[metric]
        .agg(value="mean", median_val="median", std_val="std", count="count")
        .round(2)
    )

    dow_df = (
        work.groupby(["dow_num", "day_name"], as_index=False)[metric]
        .agg(value="mean", count="count")
        .sort_values("dow_num")
        .round(2)
    )

    # Data-supported observations
    observations: List[str] = []
    if not hod_df.empty:
        peak_row = hod_df.loc[hod_df["value"].idxmax()]
        low_row = hod_df.loc[hod_df["value"].idxmin()]
        observations.append(
            f"Average {metric} peaked around {peak_row['hour_label']} ({peak_row['value']}) and reached its lowest average around {low_row['hour_label']} ({low_row['value']})."
        )

        morning_vals = work.loc[work["hour"].between(6, 11), metric]
        evening_vals = work.loc[work["hour"].between(18, 23), metric]
        if not morning_vals.empty and not evening_vals.empty:
            m_avg = round(float(morning_vals.mean()), 2)
            e_avg = round(float(evening_vals.mean()), 2)
            cmp = "higher" if e_avg > m_avg else "lower"
            observations.append(
                f"Average {metric} levels were {cmp} during evening hours (18:00-23:00: {e_avg}) compared with morning hours (06:00-11:00: {m_avg})."
            )

    if len(wvw_df) == 2:
        wkday = wvw_df.loc[wvw_df["day_type"] == "Weekday", "value"].iloc[0]
        wkend = wvw_df.loc[wvw_df["day_type"] == "Weekend", "value"].iloc[0]
        if wkday > 0:
            diff_pct = round(abs(wkday - wkend) / wkday * 100.0, 1)
            rel = "lower" if wkend < wkday else "higher"
            observations.append(
                f"Weekend average {metric} ({wkend}) was {diff_pct}% {rel} than weekday average ({wkday})."
            )

    if len(seasonal_df) >= 2:
        hi_s = seasonal_df.loc[seasonal_df["value"].idxmax()]
        lo_s = seasonal_df.loc[seasonal_df["value"].idxmin()]
        observations.append(
            f"Across observed seasons, {hi_s['season']} recorded the highest average {metric} ({hi_s['value']}) while {lo_s['season']} recorded the lowest ({lo_s['value']})."
        )

    return {
        "dataset_id": record["id"],
        "is_demo": bool(record["is_demo"]),
        "metric": metric,
        "source_layer": source_layer,
        "empty": False,
        "total_records": int(len(work)),
        "hourly_variation": hourly_df.to_dict(orient="records"),
        "daily_trend": daily_df.to_dict(orient="records"),
        "weekly_trend": weekly_df.to_dict(orient="records"),
        "monthly_trend": monthly_df.to_dict(orient="records"),
        "seasonal_trend": seasonal_df.to_dict(orient="records"),
        "hour_of_day": hod_df.to_dict(orient="records"),
        "weekday_vs_weekend": wvw_df.to_dict(orient="records"),
        "day_of_week_trend": dow_df.to_dict(orient="records"),
        "observations": observations,
    }
