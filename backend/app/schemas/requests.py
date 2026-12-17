from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class DatasetUploadResponse(BaseModel):
    dataset_id: str
    name: str
    is_demo: bool
    original_rows: int
    columns: List[str]
    stations_detected: List[str]
    warnings: List[str] = Field(default_factory=list)
    message: str


class CleaningRequest(BaseModel):
    dataset_id: Optional[str] = None
    missing_strategy: str = Field(
        default="interpolate_median",
        description="Options: interpolate_median, drop_rows, station_median, forward_fill",
    )
    remove_duplicates: bool = True
    standardize_stations: bool = True
    compute_missing_aqi: bool = True


class AnomalyRequest(BaseModel):
    dataset_id: Optional[str] = None
    target: str = Field(default="PM2.5", description="PM2.5, PM10, or AQI")
    method: str = Field(default="iqr", description="iqr or zscore")
    iqr_multiplier: float = Field(default=1.5, ge=0.5, le=5.0)
    z_threshold: float = Field(default=3.0, ge=1.5, le=6.0)
    station: Optional[str] = None
    start_date: Optional[str] = None
    end_date: Optional[str] = None


class ForecastRequest(BaseModel):
    dataset_id: Optional[str] = None
    target: str = Field(default="PM2.5", description="PM2.5 or AQI")
    station: Optional[str] = None
    horizon_hours: int = Field(default=24, ge=6, le=168)
    model_name: str = Field(
        default="moving_average",
        description="persistence, moving_average, or ridge_lag",
    )
    window_size: int = Field(default=24, ge=3, le=168)
    test_ratio: float = Field(default=0.2, ge=0.1, le=0.4)


class ReportRequest(BaseModel):
    dataset_id: Optional[str] = None
    format: str = Field(default="pdf", description="pdf, csv, or xlsx")
    include_sections: Optional[List[str]] = None


class ProcessingRequest(BaseModel):
    dataset_id: Optional[str] = None


class ApiMessage(BaseModel):
    status: str
    message: str
    data: Optional[Dict[str, Any]] = None
