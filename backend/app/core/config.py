from pathlib import Path
from pydantic_settings import BaseSettings


BASE_DIR = Path(__file__).resolve().parents[2]
DATA_DIR = BASE_DIR / "data"
RAW_DIR = DATA_DIR / "raw"
PROCESSED_DIR = DATA_DIR / "processed"
SAMPLE_DIR = DATA_DIR / "sample"
REPORTS_DIR = DATA_DIR / "reports"
DB_PATH = DATA_DIR / "bengaluru_aq.db"


class Settings(BaseSettings):
    app_name: str = "Bengaluru Air Intelligence API"
    app_version: str = "1.0.0"
    api_prefix: str = "/api"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000"
    max_upload_mb: int = 100
    java_home: str = r"C:\Program Files\Java\jdk-17"
    spark_app_name: str = "BengaluruAirQualityBDA"
    spark_master: str = "local[*]"
    database_url: str = str(DB_PATH)

    model_config = {
        "env_file": str(BASE_DIR.parent / ".env"),
        "env_file_encoding": "utf-8",
        "extra": "ignore",
    }


settings = Settings()

for directory in (DATA_DIR, RAW_DIR, PROCESSED_DIR, SAMPLE_DIR, REPORTS_DIR):
    directory.mkdir(parents=True, exist_ok=True)
