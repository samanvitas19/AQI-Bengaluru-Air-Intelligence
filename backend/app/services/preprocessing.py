"""Data cleaning & preprocessing service."""

from pathlib import Path
from typing import Any, Dict

import numpy as np
import pandas as pd

from app.core.config import PROCESSED_DIR
from app.core.logging_config import logger
from app.database.db import get_dataset_by_id, upsert_dataset
from app.services.ingestion import (
    POLLUTANT_COLUMNS,
    compute_quality_report,
    normalize_station_name,
)
from app.services.sample_data import compute_cpcb_aqi_row


def clean_dataset(
    dataset_id: str,
    missing_strategy: str = "interpolate_median",
    remove_duplicates: bool = True,
    standardize_stations: bool = True,
    compute_missing_aqi: bool = True,
) -> Dict[str, Any]:
    """Clean raw dataset and persist cleaned CSV + detailed cleaning report."""
    record = get_dataset_by_id(dataset_id)
    if not record:
        raise ValueError(f"Dataset '{dataset_id}' not found.")

    raw_path = Path(record["raw_path"])
    if not raw_path.exists():
        raise FileNotFoundError(f"Raw dataset file missing at {raw_path}")

    df = pd.read_csv(raw_path)
    original_rows = int(len(df))
    missing_before = int(df[POLLUTANT_COLUMNS].isna().sum().sum())

    # 1. Parse timestamps and remove invalid timestamps
    df["Timestamp"] = pd.to_datetime(df["Timestamp"], errors="coerce")
    invalid_timestamps_removed = int(df["Timestamp"].isna().sum())
    df = df.dropna(subset=["Timestamp"]).copy()

    # 2. Standardize station names
    inconsistent_stations_fixed = 0
    if standardize_stations:
        original_stations = df["Station"].fillna("Unknown").astype(str)
        normalized = original_stations.map(normalize_station_name)
        inconsistent_stations_fixed = int((original_stations != normalized).sum())
        df["Station"] = normalized
    else:
        df["Station"] = df["Station"].fillna("Unknown").astype(str).str.strip()

    # 3. Coerce numeric pollutants & treat negative values as invalid (NaN)
    negative_values_fixed = 0
    for col in POLLUTANT_COLUMNS:
        df[col] = pd.to_numeric(df[col], errors="coerce")
        neg_mask = df[col] < 0
        neg_cnt = int(neg_mask.sum())
        if neg_cnt > 0:
            negative_values_fixed += neg_cnt
            df.loc[neg_mask, col] = np.nan

    # 4. Sort and remove duplicates
    df = df.sort_values(["Station", "Timestamp"]).reset_index(drop=True)
    duplicates_removed = 0
    if remove_duplicates:
        before_dup = len(df)
        df = df.drop_duplicates(subset=["Timestamp", "Station"], keep="first").reset_index(drop=True)
        duplicates_removed = int(before_dup - len(df))

    # 5. Handle missing values
    pollutant_only = ["PM2.5", "PM10", "NO2", "SO2", "O3"]
    if missing_strategy == "drop_rows":
        df = df.dropna(subset=["PM2.5", "PM10", "AQI"], how="all").reset_index(drop=True)
        for col in pollutant_only:
            if df[col].isna().any():
                med = df[col].median()
                if not pd.isna(med):
                    df[col] = df[col].fillna(med)
    elif missing_strategy == "station_median":
        for col in pollutant_only:
            df[col] = df.groupby("Station")[col].transform(lambda s: s.fillna(s.median()))
            if df[col].isna().any() and not pd.isna(df[col].median()):
                df[col] = df[col].fillna(df[col].median())
    elif missing_strategy == "forward_fill":
        for col in pollutant_only:
            df[col] = df.groupby("Station")[col].ffill().bfill()
            if df[col].isna().any() and not pd.isna(df[col].median()):
                df[col] = df[col].fillna(df[col].median())
    else:  # interpolate_median
        for col in pollutant_only:
            df[col] = df.groupby("Station")[col].transform(
                lambda s: s.interpolate(method="linear", limit_direction="both")
            )
            df[col] = df.groupby("Station")[col].transform(lambda s: s.fillna(s.median()))
            if df[col].isna().any() and not pd.isna(df[col].median()):
                df[col] = df[col].fillna(df[col].median())

    # 6. Compute missing AQI from pollutants if requested
    aqi_computed_rows = 0
    if compute_missing_aqi:
        missing_aqi_mask = df["AQI"].isna()
        if missing_aqi_mask.any():
            computed = df.loc[missing_aqi_mask].apply(
                lambda r: compute_cpcb_aqi_row(r["PM2.5"], r["PM10"], r["NO2"], r["SO2"], r["O3"]),
                axis=1,
            )
            aqi_computed_rows = int(computed.notna().sum())
            df.loc[missing_aqi_mask, "AQI"] = computed
    if df["AQI"].isna().any():
        df["AQI"] = df.groupby("Station")["AQI"].transform(lambda s: s.fillna(s.median()))
        if not pd.isna(df["AQI"].median()):
            df["AQI"] = df["AQI"].fillna(df["AQI"].median())

    for col in POLLUTANT_COLUMNS:
        df[col] = df[col].round(2)

    df["Timestamp"] = df["Timestamp"].dt.strftime("%Y-%m-%d %H:%M:%S")
    cleaned_rows = int(len(df))
    missing_after = int(df[POLLUTANT_COLUMNS].isna().sum().sum())
    missing_values_handled = max(missing_before - missing_after, 0)

    cleaned_path = PROCESSED_DIR / f"{dataset_id}_cleaned.csv"
    df.to_csv(cleaned_path, index=False)

    cleaned_quality = compute_quality_report(df)
    cleaning_report = {
        "dataset_id": dataset_id,
        "original_rows": original_rows,
        "cleaned_rows": cleaned_rows,
        "rows_removed": max(original_rows - cleaned_rows, 0),
        "missing_values_before": missing_before,
        "missing_values_after": missing_after,
        "missing_values_handled": missing_values_handled,
        "duplicates_removed": duplicates_removed,
        "invalid_timestamps_removed": invalid_timestamps_removed,
        "negative_values_fixed": negative_values_fixed,
        "inconsistent_stations_fixed": inconsistent_stations_fixed,
        "aqi_computed_rows": aqi_computed_rows,
        "missing_strategy": missing_strategy,
        "final_status": "Cleaned & Ready for Spark Analytics",
        "cleaned_quality": cleaned_quality,
    }

    record["cleaned_csv_path"] = str(cleaned_path)
    record["cleaned_rows"] = cleaned_rows
    record["stations_count"] = cleaned_quality["unique_stations_count"]
    record["date_start"] = cleaned_quality["date_start"]
    record["date_end"] = cleaned_quality["date_end"]
    record["status"] = "cleaned"
    record["cleaning_report"] = cleaning_report
    upsert_dataset(record)

    logger.info(
        "Cleaned dataset %s: %d -> %d rows, %d duplicates removed, %d missing handled",
        dataset_id,
        original_rows,
        cleaned_rows,
        duplicates_removed,
        missing_values_handled,
    )
    return cleaning_report
