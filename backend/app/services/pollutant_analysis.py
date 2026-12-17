"""Pollutant distribution & AQI correlation analysis service (RQ3)."""

from typing import Any, Dict, List, Optional

import numpy as np
import pandas as pd

from app.services.dataset_loader import load_dataset_dataframe

PARAMS = ["PM2.5", "PM10", "NO2", "SO2", "O3", "AQI"]


def _corr_strength(r: float) -> str:
    ar = abs(r)
    if ar >= 0.8:
        return "Very Strong"
    if ar >= 0.6:
        return "Strong"
    if ar >= 0.4:
        return "Moderate"
    if ar >= 0.2:
        return "Weak"
    return "Very Weak"


def compute_pollutant_analysis(
    dataset_id: Optional[str] = None,
    station: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
) -> Dict[str, Any]:
    df, record, source_layer = load_dataset_dataframe(
        dataset_id=dataset_id, station=station, start_date=start_date, end_date=end_date
    )

    if df.empty:
        return {
            "dataset_id": record["id"],
            "is_demo": bool(record["is_demo"]),
            "source_layer": source_layer,
            "empty": True,
            "message": "No records match the current filters.",
            "summary_stats": [],
            "distributions": {},
            "correlation_matrix": [],
            "aqi_correlations": [],
            "scatter_data": {},
            "insights": [],
        }

    summary_stats: List[Dict[str, Any]] = []
    distributions: Dict[str, List[Dict[str, Any]]] = {}

    for col in PARAMS:
        series = df[col].dropna() if col in df.columns else pd.Series(dtype=float)
        if series.empty:
            summary_stats.append(
                {"pollutant": col, "count": 0, "mean": None, "median": None, "std": None, "min": None, "p25": None, "p75": None, "p95": None, "max": None}
            )
            distributions[col] = []
            continue

        summary_stats.append(
            {
                "pollutant": col,
                "count": int(len(series)),
                "mean": round(float(series.mean()), 2),
                "median": round(float(series.median()), 2),
                "std": round(float(series.std()), 2) if len(series) > 1 else 0.0,
                "min": round(float(series.min()), 2),
                "p25": round(float(series.quantile(0.25)), 2),
                "p75": round(float(series.quantile(0.75)), 2),
                "p95": round(float(series.quantile(0.95)), 2),
                "max": round(float(series.max()), 2),
            }
        )

        counts, edges = np.histogram(series.to_numpy(), bins=10)
        bins = []
        for i in range(len(counts)):
            bins.append(
                {
                    "range": f"{edges[i]:.1f}-{edges[i + 1]:.1f}",
                    "midpoint": round(float((edges[i] + edges[i + 1]) / 2.0), 1),
                    "count": int(counts[i]),
                }
            )
        distributions[col] = bins

    # Correlation matrix
    available_cols = [c for c in PARAMS if c in df.columns and df[c].notna().sum() >= 3]
    corr_df = df[available_cols].corr(method="pearson") if available_cols else pd.DataFrame()

    correlation_matrix: List[Dict[str, Any]] = []
    for row_col in PARAMS:
        row_obj: Dict[str, Any] = {"parameter": row_col}
        for col_col in PARAMS:
            if row_col in corr_df.index and col_col in corr_df.columns:
                val = corr_df.loc[row_col, col_col]
                row_obj[col_col] = round(float(val), 3) if pd.notna(val) else None
            else:
                row_obj[col_col] = None
        correlation_matrix.append(row_obj)

    aqi_correlations: List[Dict[str, Any]] = []
    if "AQI" in corr_df.columns:
        for p in ["PM2.5", "PM10", "NO2", "SO2", "O3"]:
            if p in corr_df.index and pd.notna(corr_df.loc[p, "AQI"]):
                r = round(float(corr_df.loc[p, "AQI"]), 3)
                aqi_correlations.append(
                    {
                        "pollutant": p,
                        "correlation": r,
                        "abs_correlation": round(abs(r), 3),
                        "direction": "Positive" if r >= 0 else "Negative",
                        "strength": _corr_strength(r),
                    }
                )
        aqi_correlations.sort(key=lambda x: x["abs_correlation"], reverse=True)

    # Scatter samples against AQI (max 350 points for smooth UI rendering)
    scatter_data: Dict[str, List[Dict[str, Any]]] = {}
    sample_df = df.dropna(subset=["AQI"])
    if len(sample_df) > 350:
        idx = np.linspace(0, len(sample_df) - 1, 350, dtype=int)
        sample_df = sample_df.iloc[idx]

    for p in ["PM2.5", "PM10", "NO2", "SO2", "O3"]:
        if p in sample_df.columns:
            pts = sample_df[["Station", "AQI", p]].dropna()
            scatter_data[p] = [
                {"x": round(float(r[p]), 2), "y": round(float(r["AQI"]), 2), "station": r["Station"]}
                for _, r in pts.iterrows()
            ]

    insights: List[str] = []
    if aqi_correlations:
        top = aqi_correlations[0]
        insights.append(
            f"{top['pollutant']} shows the strongest linear association with AQI (Pearson r = {top['correlation']}, {top['strength']} {top['direction']} correlation)."
        )
        if len(aqi_correlations) >= 2:
            sec = aqi_correlations[1]
            insights.append(
                f"{sec['pollutant']} is the second most strongly correlated parameter with AQI (r = {sec['correlation']}, {sec['strength']})."
            )
        insights.append(
            "Note: Pearson correlation measures linear co-movement between pollutant levels and AQI; strong correlation does not by itself prove independent physical causation."
        )

    return {
        "dataset_id": record["id"],
        "is_demo": bool(record["is_demo"]),
        "source_layer": source_layer,
        "empty": False,
        "summary_stats": summary_stats,
        "distributions": distributions,
        "correlation_matrix": correlation_matrix,
        "aqi_correlations": aqi_correlations,
        "scatter_data": scatter_data,
        "insights": insights,
    }
