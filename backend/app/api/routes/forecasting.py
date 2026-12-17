"""Forecasting API routes."""

from fastapi import APIRouter, HTTPException

from app.schemas.requests import ForecastRequest
from app.services.forecasting import run_forecast

router = APIRouter(prefix="/forecast", tags=["Forecasting"])


@router.post("/run")
def execute_forecast(req: ForecastRequest):
    try:
        return run_forecast(
            dataset_id=req.dataset_id,
            target=req.target,
            station=req.station,
            horizon_hours=req.horizon_hours,
            model_name=req.model_name,
            window_size=req.window_size,
            test_ratio=req.test_ratio,
            save_run=True,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
