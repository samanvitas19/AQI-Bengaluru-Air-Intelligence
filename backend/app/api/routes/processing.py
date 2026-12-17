"""Big Data PySpark processing routes."""

from typing import Optional

from fastapi import APIRouter, HTTPException

from app.schemas.requests import ProcessingRequest
from app.services.spark_engine import get_latest_processing_status, run_spark_pipeline

router = APIRouter(prefix="/processing", tags=["Big Data Processing (PySpark)"])


@router.get("/status")
def processing_status(dataset_id: Optional[str] = None):
    try:
        return get_latest_processing_status(dataset_id=dataset_id)
    except ValueError as exc:
        return {"status": "no_dataset", "message": str(exc), "spark_queries": [], "pipeline_stages": []}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.post("/run")
def run_processing(req: ProcessingRequest | None = None):
    try:
        ds_id = req.dataset_id if req else None
        return run_spark_pipeline(dataset_id=ds_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Spark pipeline error: {exc}") from exc
