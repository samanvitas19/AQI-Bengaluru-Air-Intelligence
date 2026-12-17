"""Shared dataset loading and filtering utility for analytical services."""

from pathlib import Path
from typing import Any, Dict, Optional, Tuple

import pandas as pd

from app.database.db import get_active_dataset, get_dataset_by_id


def resolve_dataset_record(dataset_id: Optional[str] = None) -> Dict[str, Any]:
    record = get_dataset_by_id(dataset_id) if dataset_id else get_active_dataset()
    if not record:
        raise ValueError(
            "No dataset is currently loaded. Upload a CSV file or load the Demo Dataset in Dataset Management."
        )
    return record


def load_dataset_dataframe(
    dataset_id: Optional[str] = None,
    station: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    prefer_cleaned: bool = True,
) -> Tuple[pd.DataFrame, Dict[str, Any], str]:
    """Load active dataset from Parquet (preferred), cleaned CSV, or raw CSV, applying optional filters."""
    record = resolve_dataset_record(dataset_id)

    parquet_path = Path(record["parquet_path"]) if record.get("parquet_path") else None
    cleaned_path = Path(record["cleaned_csv_path"]) if record.get("cleaned_csv_path") else None
    raw_path = Path(record["raw_path"])

    source_layer = "raw_csv"
    if prefer_cleaned and parquet_path and parquet_path.exists():
        df = pd.read_parquet(parquet_path)
        source_layer = "spark_parquet"
    elif prefer_cleaned and cleaned_path and cleaned_path.exists():
        df = pd.read_csv(cleaned_path)
        source_layer = "cleaned_csv"
    elif raw_path.exists():
        df = pd.read_csv(raw_path)
        source_layer = "raw_csv"
    else:
        raise FileNotFoundError("Dataset files could not be found on disk.")

    df["Timestamp"] = pd.to_datetime(df["Timestamp"], errors="coerce")
    df = df.dropna(subset=["Timestamp"]).copy()

    for col in ["PM2.5", "PM10", "NO2", "SO2", "O3", "AQI"]:
        if col in df.columns:
            df[col] = pd.to_numeric(df[col], errors="coerce")

    if station and station.lower() not in ("all", "all stations", ""):
        df = df[df["Station"] == station].copy()

    if start_date:
        start_dt = pd.to_datetime(start_date, errors="coerce")
        if pd.notna(start_dt):
            df = df[df["Timestamp"] >= start_dt].copy()

    if end_date:
        end_dt = pd.to_datetime(end_date, errors="coerce")
        if pd.notna(end_dt):
            # Include full end day if date-only string provided
            if len(end_date.strip()) <= 10:
                end_dt = end_dt + pd.Timedelta(days=1) - pd.Timedelta(seconds=1)
            df = df[df["Timestamp"] <= end_dt].copy()

    df = df.sort_values("Timestamp").reset_index(drop=True)
    return df, record, source_layer
