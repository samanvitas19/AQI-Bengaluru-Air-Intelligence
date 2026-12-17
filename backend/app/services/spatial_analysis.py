"""Spatial / station-wise air quality comparison service (RQ1)."""

from typing import Any, Dict, List, Optional

import numpy as np
import pandas as pd

from app.services.dataset_loader import load_dataset_dataframe

HEATMAP_POLLUTANTS = ["PM2.5", "PM10", "NO2", "SO2", "O3", "AQI"]


def _aqi_band(aqi: float) -> str:
    if pd.isna(aqi):
        return "Unknown"
    if aqi <= 50:
        return "Good"
    if aqi <= 100:
        return "Satisfactory"
    if aqi <= 200:
        return "Moderate"
    if aqi <= 300:
        return "Poor"
    if aqi <= 400:
        return "Very Poor"
    return "Severe"


def compute_spatial_analysis(
    dataset_id: Optional[str] = None,
    station: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
) -> Dict[str, Any]:
    df, record, source_layer = load_dataset_dataframe(
        dataset_id=dataset_id, station=None, start_date=start_date, end_date=end_date
    )

    if df.empty:
        return {
            "dataset_id": record["id"],
            "is_demo": bool(record["is_demo"]),
            "source_layer": source_layer,
            "empty": True,
            "message": "No observations available for the selected date range.",
            "station_rankings": [],
            "heatmap_matrix": [],
            "has_coordinates": False,
            "coordinates": [],
            "observations": [],
        }

    grouped = (
        df.assign(elevated=(df["AQI"] > 100).astype(int))
        .groupby("Station", as_index=False)
        .agg(
            observations=("Timestamp", "count"),
            avg_aqi=("AQI", "mean"),
            max_aqi=("AQI", "max"),
            avg_pm25=("PM2.5", "mean"),
            max_pm25=("PM2.5", "max"),
            avg_pm10=("PM10", "mean"),
            avg_no2=("NO2", "mean"),
            avg_so2=("SO2", "mean"),
            avg_o3=("O3", "mean"),
            elevated_aqi_hours=("elevated", "sum"),
        )
        .sort_values("avg_aqi", ascending=False)
        .reset_index(drop=True)
    )

    numeric_cols = [
        "avg_aqi",
        "max_aqi",
        "avg_pm25",
        "max_pm25",
        "avg_pm10",
        "avg_no2",
        "avg_so2",
        "avg_o3",
    ]
    for col in numeric_cols:
        grouped[col] = grouped[col].round(2)

    grouped["rank"] = np.arange(1, len(grouped) + 1)
    grouped["aqi_band"] = grouped["avg_aqi"].map(_aqi_band)
    grouped["elevated_pct"] = (
        grouped["elevated_aqi_hours"] / grouped["observations"].clip(lower=1) * 100.0
    ).round(1)

    rankings = grouped.where(pd.notna(grouped), None).to_dict(orient="records")

    # Heatmap matrix: station vs pollutant with min-max normalized intensity
    col_bounds: Dict[str, tuple[float, float]] = {}
    col_map = {
        "PM2.5": "avg_pm25",
        "PM10": "avg_pm10",
        "NO2": "avg_no2",
        "SO2": "avg_so2",
        "O3": "avg_o3",
        "AQI": "avg_aqi",
    }
    for label, col_name in col_map.items():
        vals = grouped[col_name].dropna()
        col_bounds[label] = (
            float(vals.min()) if not vals.empty else 0.0,
            float(vals.max()) if not vals.empty else 1.0,
        )

    heatmap_matrix: List[Dict[str, Any]] = []
    for row in rankings:
        cells = []
        for label, col_name in col_map.items():
            val = row.get(col_name)
            lo, hi = col_bounds[label]
            intensity = 0.5 if hi == lo or val is None else (float(val) - lo) / (hi - lo)
            cells.append(
                {
                    "pollutant": label,
                    "value": val,
                    "intensity": round(float(intensity), 3),
                }
            )
        heatmap_matrix.append({"station": row["Station"], "cells": cells})

    # Check if actual coordinates exist in dataset (never invent coordinates!)
    has_coordinates = False
    coordinates: List[Dict[str, Any]] = []
    if "Latitude" in df.columns and "Longitude" in df.columns:
        coord_df = (
            df.dropna(subset=["Latitude", "Longitude"])
            .groupby("Station", as_index=False)
            .agg(latitude=("Latitude", "mean"), longitude=("Longitude", "mean"))
        )
        if not coord_df.empty:
            has_coordinates = True
            rank_lookup = {r["Station"]: r for r in rankings}
            for _, crow in coord_df.iterrows():
                st = crow["Station"]
                info = rank_lookup.get(st, {})
                coordinates.append(
                    {
                        "station": st,
                        "latitude": round(float(crow["latitude"]), 5),
                        "longitude": round(float(crow["longitude"]), 5),
                        "avg_aqi": info.get("avg_aqi"),
                        "avg_pm25": info.get("avg_pm25"),
                    }
                )

    highest = rankings[0] if rankings else None
    lowest = rankings[-1] if rankings else None

    selected_detail = None
    if station and station.lower() not in ("all", "all stations", ""):
        for r in rankings:
            if r["Station"] == station:
                selected_detail = r
                break

    observations: List[str] = []
    if highest and lowest and highest["Station"] != lowest["Station"]:
        if highest.get("avg_aqi") is not None and lowest.get("avg_aqi") is not None:
            gap = round(float(highest["avg_aqi"]) - float(lowest["avg_aqi"]), 2)
            observations.append(
                f"{highest['Station']} recorded the highest average AQI ({highest['avg_aqi']}, {highest['aqi_band']}) while {lowest['Station']} recorded the lowest ({lowest['avg_aqi']}, {lowest['aqi_band']}), a spread of {gap} AQI points."
            )
        if highest.get("avg_pm25") is not None:
            observations.append(
                f"At {highest['Station']}, mean PM2.5 reached {highest['avg_pm25']} ug/m3 with {highest['elevated_pct']}% of observations exceeding AQI 100."
            )

    return {
        "dataset_id": record["id"],
        "is_demo": bool(record["is_demo"]),
        "source_layer": source_layer,
        "empty": False,
        "stations_count": len(rankings),
        "highest_station": highest,
        "lowest_station": lowest,
        "selected_station": selected_detail,
        "station_rankings": rankings,
        "heatmap_matrix": heatmap_matrix,
        "has_coordinates": has_coordinates,
        "coordinates": coordinates,
        "coordinate_notice": (
            "Station markers plotted from Latitude/Longitude columns in uploaded dataset."
            if has_coordinates
            else "Geographical coordinates are not present in this dataset; displaying station comparison charts without fabricated map markers."
        ),
        "observations": observations,
    }
