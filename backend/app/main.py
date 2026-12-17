"""FastAPI entry point for Bengaluru Air Intelligence."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import analytics, dashboard, dataset, forecasting, processing, reports
from app.core.config import settings
from app.core.logging_config import logger
from app.database.db import init_db, list_datasets
from app.services.sample_data import generate_csv_template


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    generate_csv_template()
    existing = list_datasets()
    logger.info("Database initialized (%d dataset(s) registered).", len(existing))
    yield


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description=(
        "Big Data Analytics platform for Bengaluru multi-station air quality analysis, "
        "PySpark processing, anomaly detection, and forecasting."
    ),
    lifespan=lifespan,
)

origins = [o.strip() for o in settings.cors_origins.split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins or ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(dataset.router, prefix=settings.api_prefix)
app.include_router(dashboard.router, prefix=settings.api_prefix)
app.include_router(processing.router, prefix=settings.api_prefix)
app.include_router(analytics.router, prefix=settings.api_prefix)
app.include_router(forecasting.router, prefix=settings.api_prefix)
app.include_router(reports.router, prefix=settings.api_prefix)


@app.get("/api/health", tags=["Health"])
def health_check():
    return {
        "status": "healthy",
        "service": settings.app_name,
        "version": settings.app_version,
    }
