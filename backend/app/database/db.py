import json
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from app.core.config import DB_PATH


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


@contextmanager
def get_connection():
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def init_db() -> None:
    """Initialize SQLite schema for datasets, processing jobs, analytics cache, forecasts, and reports."""
    with get_connection() as conn:
        cur = conn.cursor()
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS datasets (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                source_type TEXT NOT NULL,
                is_demo INTEGER NOT NULL DEFAULT 0,
                is_active INTEGER NOT NULL DEFAULT 0,
                raw_path TEXT NOT NULL,
                cleaned_csv_path TEXT,
                parquet_path TEXT,
                original_rows INTEGER DEFAULT 0,
                cleaned_rows INTEGER DEFAULT 0,
                stations_count INTEGER DEFAULT 0,
                date_start TEXT,
                date_end TEXT,
                status TEXT NOT NULL DEFAULT 'uploaded',
                cleaning_report_json TEXT,
                quality_report_json TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
            """
        )
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS processing_jobs (
                id TEXT PRIMARY KEY,
                dataset_id TEXT NOT NULL,
                engine TEXT NOT NULL,
                status TEXT NOT NULL,
                records_processed INTEGER DEFAULT 0,
                stations_count INTEGER DEFAULT 0,
                duration_seconds REAL DEFAULT 0.0,
                cleaning_summary_json TEXT,
                spark_queries_json TEXT,
                error_message TEXT,
                created_at TEXT NOT NULL,
                FOREIGN KEY(dataset_id) REFERENCES datasets(id)
            )
            """
        )
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS anomaly_runs (
                id TEXT PRIMARY KEY,
                dataset_id TEXT NOT NULL,
                target TEXT NOT NULL,
                method TEXT NOT NULL,
                params_json TEXT,
                total_checked INTEGER DEFAULT 0,
                anomalies_count INTEGER DEFAULT 0,
                anomaly_pct REAL DEFAULT 0.0,
                result_json TEXT,
                created_at TEXT NOT NULL,
                FOREIGN KEY(dataset_id) REFERENCES datasets(id)
            )
            """
        )
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS forecast_runs (
                id TEXT PRIMARY KEY,
                dataset_id TEXT NOT NULL,
                target TEXT NOT NULL,
                station TEXT,
                model_name TEXT NOT NULL,
                horizon_hours INTEGER NOT NULL,
                metrics_json TEXT,
                result_json TEXT,
                created_at TEXT NOT NULL,
                FOREIGN KEY(dataset_id) REFERENCES datasets(id)
            )
            """
        )
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS generated_reports (
                id TEXT PRIMARY KEY,
                dataset_id TEXT NOT NULL,
                format TEXT NOT NULL,
                file_path TEXT NOT NULL,
                filename TEXT NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY(dataset_id) REFERENCES datasets(id)
            )
            """
        )


def set_active_dataset(dataset_id: str) -> None:
    with get_connection() as conn:
        cur = conn.cursor()
        cur.execute("UPDATE datasets SET is_active = 0")
        cur.execute(
            "UPDATE datasets SET is_active = 1, updated_at = ? WHERE id = ?",
            (utc_now_iso(), dataset_id),
        )


def get_active_dataset() -> Optional[Dict[str, Any]]:
    with get_connection() as conn:
        cur = conn.cursor()
        row = cur.execute(
            "SELECT * FROM datasets WHERE is_active = 1 ORDER BY updated_at DESC LIMIT 1"
        ).fetchone()
        if not row:
            row = cur.execute(
                "SELECT * FROM datasets ORDER BY updated_at DESC LIMIT 1"
            ).fetchone()
        return dict(row) if row else None


def get_dataset_by_id(dataset_id: str) -> Optional[Dict[str, Any]]:
    with get_connection() as conn:
        row = conn.execute(
            "SELECT * FROM datasets WHERE id = ?", (dataset_id,)
        ).fetchone()
        return dict(row) if row else None


def list_datasets() -> List[Dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute(
            "SELECT * FROM datasets ORDER BY is_active DESC, updated_at DESC"
        ).fetchall()
        return [dict(r) for r in rows]


def upsert_dataset(record: Dict[str, Any]) -> None:
    now = utc_now_iso()
    with get_connection() as conn:
        existing = conn.execute(
            "SELECT id FROM datasets WHERE id = ?", (record["id"],)
        ).fetchone()
        if existing:
            conn.execute(
                """
                UPDATE datasets SET
                    name = ?, source_type = ?, is_demo = ?, is_active = ?,
                    raw_path = ?, cleaned_csv_path = ?, parquet_path = ?,
                    original_rows = ?, cleaned_rows = ?, stations_count = ?,
                    date_start = ?, date_end = ?, status = ?,
                    cleaning_report_json = ?, quality_report_json = ?, updated_at = ?
                WHERE id = ?
                """,
                (
                    record["name"],
                    record["source_type"],
                    int(bool(record.get("is_demo", False))),
                    int(bool(record.get("is_active", False))),
                    record["raw_path"],
                    record.get("cleaned_csv_path"),
                    record.get("parquet_path"),
                    record.get("original_rows", 0),
                    record.get("cleaned_rows", 0),
                    record.get("stations_count", 0),
                    record.get("date_start"),
                    record.get("date_end"),
                    record.get("status", "uploaded"),
                    json.dumps(record.get("cleaning_report")) if record.get("cleaning_report") is not None else record.get("cleaning_report_json"),
                    json.dumps(record.get("quality_report")) if record.get("quality_report") is not None else record.get("quality_report_json"),
                    now,
                    record["id"],
                ),
            )
        else:
            conn.execute(
                """
                INSERT INTO datasets (
                    id, name, source_type, is_demo, is_active,
                    raw_path, cleaned_csv_path, parquet_path,
                    original_rows, cleaned_rows, stations_count,
                    date_start, date_end, status,
                    cleaning_report_json, quality_report_json,
                    created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    record["id"],
                    record["name"],
                    record["source_type"],
                    int(bool(record.get("is_demo", False))),
                    int(bool(record.get("is_active", False))),
                    record["raw_path"],
                    record.get("cleaned_csv_path"),
                    record.get("parquet_path"),
                    record.get("original_rows", 0),
                    record.get("cleaned_rows", 0),
                    record.get("stations_count", 0),
                    record.get("date_start"),
                    record.get("date_end"),
                    record.get("status", "uploaded"),
                    json.dumps(record.get("cleaning_report")) if record.get("cleaning_report") is not None else None,
                    json.dumps(record.get("quality_report")) if record.get("quality_report") is not None else None,
                    now,
                    now,
                ),
            )
