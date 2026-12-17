"""Insights and report generation/download API routes."""

from pathlib import Path
from typing import Optional

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse

from app.database.db import get_connection
from app.schemas.requests import ReportRequest
from app.services.insights_service import compute_automated_insights
from app.services.report_generator import generate_report

router = APIRouter(prefix="/reports", tags=["Insights & Reports"])


@router.get("/insights")
def get_insights(dataset_id: Optional[str] = None):
    try:
        return compute_automated_insights(dataset_id=dataset_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.post("/generate")
def create_report(req: ReportRequest):
    try:
        return generate_report(dataset_id=req.dataset_id, fmt=req.format)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Report generation failed: {exc}") from exc


@router.get("/list")
def list_generated_reports(dataset_id: Optional[str] = None):
    with get_connection() as conn:
        if dataset_id:
            rows = conn.execute(
                "SELECT id, dataset_id, format, filename, created_at FROM generated_reports WHERE dataset_id = ? ORDER BY created_at DESC LIMIT 20",
                (dataset_id,),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT id, dataset_id, format, filename, created_at FROM generated_reports ORDER BY created_at DESC LIMIT 20"
            ).fetchall()
    return {"reports": [dict(r) for r in rows]}


@router.get("/download/{report_id}")
def download_report(report_id: str):
    with get_connection() as conn:
        row = conn.execute(
            "SELECT * FROM generated_reports WHERE id = ?", (report_id,)
        ).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Report not found.")
    file_path = Path(row["file_path"])
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Report file missing on disk.")

    media_map = {
        "pdf": "application/pdf",
        "csv": "text/csv",
        "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }
    return FileResponse(
        file_path,
        media_type=media_map.get(row["format"], "application/octet-stream"),
        filename=row["filename"],
    )
