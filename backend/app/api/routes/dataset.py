"""Dataset management API routes."""

import json
import zipfile
from io import BytesIO
from pathlib import Path
from typing import List, Optional

import pandas as pd
from fastapi import APIRouter, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse, StreamingResponse

from app.core.config import settings
from app.database.db import get_dataset_by_id, list_datasets, set_active_dataset
from app.schemas.requests import CleaningRequest
from app.services.dataset_loader import load_dataset_dataframe, resolve_dataset_record
from app.services.ingestion import ingest_csv_files
from app.services.preprocessing import clean_dataset
from app.services.sample_data import generate_csv_template, generate_demo_dataset
from app.services.spark_engine import run_spark_pipeline

router = APIRouter(prefix="/dataset", tags=["Dataset Management"])


@router.post("/upload")
async def upload_datasets(
    files: List[UploadFile] = File(...),
    dataset_name: Optional[str] = Form(default=None),
    auto_process: bool = Form(default=False),
):
    max_bytes = settings.max_upload_mb * 1024 * 1024
    file_tuples = []

    for upload in files:
        fname = upload.filename or "uploaded.csv"
        if not fname.lower().endswith(".csv"):
            raise HTTPException(status_code=400, detail=f"Only CSV files are supported (received '{fname}').")
        content = await upload.read()
        if len(content) > max_bytes:
            raise HTTPException(
                status_code=413,
                detail=f"File '{fname}' exceeds the {settings.max_upload_mb} MB upload limit.",
            )
        if not content.strip():
            raise HTTPException(status_code=400, detail=f"File '{fname}' is empty.")
        file_tuples.append((fname, content))

    try:
        res = ingest_csv_files(file_tuples, dataset_name=dataset_name, is_demo=False)
        if auto_process:
            clean_res = clean_dataset(res["dataset_id"])
            spark_res = run_spark_pipeline(res["dataset_id"])
            res["cleaning_report"] = clean_res
            res["spark_summary"] = {
                "engine": spark_res["engine"],
                "records_processed": spark_res["records_processed"],
                "duration_seconds": spark_res["duration_seconds"],
            }
        return res
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Ingestion failed: {exc}") from exc


@router.post("/load-demo")
def load_demo_dataset(run_pipeline: bool = True):
    """Generate and ingest the clearly-labeled DEMO dataset for testing."""
    demo_path = generate_demo_dataset()
    content = demo_path.read_bytes()
    res = ingest_csv_files(
        [("bengaluru_demo_air_quality.csv", content)],
        dataset_name="Bengaluru Multi-Station Hourly Air Quality (DEMO DATA)",
        is_demo=True,
    )
    if run_pipeline:
        res["cleaning_report"] = clean_dataset(res["dataset_id"])
        spark_res = run_spark_pipeline(res["dataset_id"])
        res["spark_summary"] = {
            "engine": spark_res["engine"],
            "spark_active": spark_res["spark_active"],
            "records_processed": spark_res["records_processed"],
            "duration_seconds": spark_res["duration_seconds"],
        }
    return res


@router.get("/overview")
def dataset_overview(dataset_id: Optional[str] = None):
    all_ds = list_datasets()
    if not all_ds:
        return {
            "has_dataset": False,
            "active_dataset": None,
            "datasets": [],
            "stations": [],
        }

    record = resolve_dataset_record(dataset_id)
    df, _, source_layer = load_dataset_dataframe(dataset_id=record["id"], prefer_cleaned=True)
    stations = sorted(df["Station"].dropna().unique().tolist()) if not df.empty else []

    quality = json.loads(record["quality_report_json"]) if record.get("quality_report_json") else {}
    cleaning = json.loads(record["cleaning_report_json"]) if record.get("cleaning_report_json") else None

    return {
        "has_dataset": True,
        "active_dataset": {
            "id": record["id"],
            "name": record["name"],
            "source_type": record["source_type"],
            "is_demo": bool(record["is_demo"]),
            "status": record["status"],
            "original_rows": record["original_rows"],
            "cleaned_rows": record["cleaned_rows"],
            "stations_count": record["stations_count"],
            "date_start": record["date_start"],
            "date_end": record["date_end"],
            "source_layer": source_layer,
            "has_cleaned_csv": bool(record.get("cleaned_csv_path") and Path(record["cleaned_csv_path"]).exists()),
            "has_parquet": bool(record.get("parquet_path") and Path(record["parquet_path"]).exists()),
            "created_at": record["created_at"],
            "updated_at": record["updated_at"],
        },
        "stations": stations,
        "quality_report": quality,
        "cleaning_report": cleaning,
        "datasets": [
            {
                "id": d["id"],
                "name": d["name"],
                "is_demo": bool(d["is_demo"]),
                "is_active": bool(d["is_active"]),
                "status": d["status"],
                "original_rows": d["original_rows"],
                "cleaned_rows": d["cleaned_rows"],
                "stations_count": d["stations_count"],
                "created_at": d["created_at"],
            }
            for d in all_ds
        ],
    }


@router.post("/activate/{dataset_id}")
def activate_dataset(dataset_id: str):
    rec = get_dataset_by_id(dataset_id)
    if not rec:
        raise HTTPException(status_code=404, detail="Dataset not found.")
    set_active_dataset(dataset_id)
    return {"status": "ok", "active_dataset_id": dataset_id, "name": rec["name"]}


@router.get("/preview")
def preview_dataset(
    dataset_id: Optional[str] = None,
    stage: str = Query(default="auto", pattern="^(auto|raw|cleaned)$"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=5, le=200),
    station: Optional[str] = None,
    search: Optional[str] = None,
    sort_by: Optional[str] = None,
    sort_dir: str = Query(default="desc", pattern="^(asc|desc)$"),
):
    try:
        record = resolve_dataset_record(dataset_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc

    if stage == "raw":
        path = Path(record["raw_path"])
        loaded_stage = "raw"
    elif stage == "cleaned":
        if not record.get("cleaned_csv_path") or not Path(record["cleaned_csv_path"]).exists():
            raise HTTPException(status_code=400, detail="Cleaned dataset not generated yet. Run cleaning first.")
        path = Path(record["cleaned_csv_path"])
        loaded_stage = "cleaned"
    else:
        if record.get("cleaned_csv_path") and Path(record["cleaned_csv_path"]).exists():
            path = Path(record["cleaned_csv_path"])
            loaded_stage = "cleaned"
        else:
            path = Path(record["raw_path"])
            loaded_stage = "raw"

    df = pd.read_csv(path)
    if station and station.lower() not in ("all", "all stations", ""):
        df = df[df["Station"].astype(str) == station]

    if search and search.strip():
        q = search.strip().lower()
        mask = df.apply(lambda r: q in " ".join(r.astype(str).tolist()).lower(), axis=1)
        df = df[mask]

    if sort_by and sort_by in df.columns:
        df = df.sort_values(sort_by, ascending=(sort_dir == "asc"), na_position="last")

    total_rows = int(len(df))
    start = (page - 1) * page_size
    end = start + page_size
    slice_df = df.iloc[start:end].where(pd.notna(df.iloc[start:end]), None)

    return {
        "dataset_id": record["id"],
        "is_demo": bool(record["is_demo"]),
        "stage": loaded_stage,
        "columns": list(df.columns),
        "total_rows": total_rows,
        "page": page,
        "page_size": page_size,
        "total_pages": max(1, (total_rows + page_size - 1) // page_size),
        "rows": slice_df.to_dict(orient="records"),
    }


@router.post("/clean")
def run_cleaning(req: CleaningRequest):
    try:
        record = resolve_dataset_record(req.dataset_id)
        report = clean_dataset(
            dataset_id=record["id"],
            missing_strategy=req.missing_strategy,
            remove_duplicates=req.remove_duplicates,
            standardize_stations=req.standardize_stations,
            compute_missing_aqi=req.compute_missing_aqi,
        )
        return report
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Cleaning failed: {exc}") from exc


@router.get("/quality")
def dataset_quality(dataset_id: Optional[str] = None):
    try:
        record = resolve_dataset_record(dataset_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc

    raw_quality = json.loads(record["quality_report_json"]) if record.get("quality_report_json") else {}
    cleaning_report = json.loads(record["cleaning_report_json"]) if record.get("cleaning_report_json") else None

    return {
        "dataset_id": record["id"],
        "name": record["name"],
        "is_demo": bool(record["is_demo"]),
        "status": record["status"],
        "raw_quality": raw_quality,
        "cleaning_report": cleaning_report,
    }


@router.get("/template")
def download_csv_template():
    path = generate_csv_template()
    return FileResponse(path, media_type="text/csv", filename="bengaluru_aq_template.csv")


@router.get("/download/csv")
def download_cleaned_csv(dataset_id: Optional[str] = None):
    try:
        record = resolve_dataset_record(dataset_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc

    target = record.get("cleaned_csv_path") or record.get("raw_path")
    if not target or not Path(target).exists():
        raise HTTPException(status_code=404, detail="CSV file not found.")
    return FileResponse(target, media_type="text/csv", filename=f"{record['id']}_cleaned.csv")


@router.get("/download/parquet")
def download_parquet(dataset_id: Optional[str] = None):
    try:
        record = resolve_dataset_record(dataset_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc

    pq = record.get("parquet_path")
    if not pq or not Path(pq).exists():
        raise HTTPException(status_code=400, detail="Parquet dataset not created yet. Run Big Data Processing first.")

    pq_path = Path(pq)
    if pq_path.is_file():
        return FileResponse(pq_path, media_type="application/octet-stream", filename=f"{record['id']}_processed.parquet")

    # Spark writes Parquet as a directory of part-*.parquet files; package into a zip archive if directory
    buf = BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        for file in pq_path.rglob("*"):
            if file.is_file():
                zf.write(file, arcname=file.relative_to(pq_path))
    buf.seek(0)
    return StreamingResponse(
        buf,
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{record["id"]}_processed_parquet.zip"'},
    )
