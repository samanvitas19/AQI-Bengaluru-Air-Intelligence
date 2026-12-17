"""Temporal, spatial, pollutant, correlation, and anomaly routes."""

from io import StringIO
from typing import Optional

import pandas as pd
from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import StreamingResponse

from app.schemas.requests import AnomalyRequest
from app.services.anomaly_detection import detect_anomalies
from app.services.pollutant_analysis import compute_pollutant_analysis
from app.services.spatial_analysis import compute_spatial_analysis
from app.services.temporal_analysis import compute_temporal_analysis

router = APIRouter(prefix="/analytics", tags=["Analytics & Anomaly Detection"])


@router.get("/temporal")
def temporal_analytics(
    dataset_id: Optional[str] = None,
    metric: str = Query(default="AQI"),
    station: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
):
    try:
        return compute_temporal_analysis(
            dataset_id=dataset_id, metric=metric, station=station, start_date=start_date, end_date=end_date
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.get("/spatial")
def spatial_analytics(
    dataset_id: Optional[str] = None,
    station: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
):
    try:
        return compute_spatial_analysis(
            dataset_id=dataset_id, station=station, start_date=start_date, end_date=end_date
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.get("/pollutants")
def pollutant_analytics(
    dataset_id: Optional[str] = None,
    station: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
):
    try:
        return compute_pollutant_analysis(
            dataset_id=dataset_id, station=station, start_date=start_date, end_date=end_date
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.get("/correlation")
def correlation_analytics(
    dataset_id: Optional[str] = None,
    station: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
):
    try:
        res = compute_pollutant_analysis(
            dataset_id=dataset_id, station=station, start_date=start_date, end_date=end_date
        )
        return {
            "dataset_id": res["dataset_id"],
            "is_demo": res["is_demo"],
            "correlation_matrix": res["correlation_matrix"],
            "aqi_correlations": res["aqi_correlations"],
            "insights": res["insights"],
        }
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.post("/anomalies")
def anomaly_detection(req: AnomalyRequest):
    try:
        return detect_anomalies(
            dataset_id=req.dataset_id,
            target=req.target,
            method=req.method,
            iqr_multiplier=req.iqr_multiplier,
            z_threshold=req.z_threshold,
            station=req.station,
            start_date=req.start_date,
            end_date=req.end_date,
            save_run=True,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.get("/anomalies/download")
def download_anomalies_csv(
    dataset_id: Optional[str] = None,
    target: str = "PM2.5",
    method: str = "iqr",
    iqr_multiplier: float = 1.5,
    z_threshold: float = 3.0,
    station: Optional[str] = None,
):
    res = detect_anomalies(
        dataset_id=dataset_id,
        target=target,
        method=method,
        iqr_multiplier=iqr_multiplier,
        z_threshold=z_threshold,
        station=station,
        save_run=False,
    )
    df = pd.DataFrame(res.get("anomalies", []))
    buf = StringIO()
    df.to_csv(buf, index=False)
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="bengaluru_anomalies_{target}.csv"'},
    )
