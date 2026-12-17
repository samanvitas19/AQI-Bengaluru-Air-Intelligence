"""Apache Spark / PySpark Big Data processing engine and Spark SQL analytics."""

import json
import os
import shutil
import sys
import time
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import pandas as pd

from app.core.config import PROCESSED_DIR, settings
from app.core.logging_config import logger
from app.database.db import get_connection, get_dataset_by_id, upsert_dataset, utc_now_iso
from app.services.dataset_loader import resolve_dataset_record
from app.services.preprocessing import clean_dataset


SPARK_QUERIES_META = [
    {
        "id": "q1_avg_aqi_by_station",
        "title": "1. Average AQI by Station",
        "description": "Computes mean, min, and max AQI grouped by monitoring station.",
        "sql": """SELECT Station,
       ROUND(AVG(AQI), 2) AS avg_aqi,
       ROUND(MIN(AQI), 2) AS min_aqi,
       ROUND(MAX(AQI), 2) AS max_aqi,
       COUNT(*) AS observations
FROM air_quality
GROUP BY Station
ORDER BY avg_aqi DESC""",
    },
    {
        "id": "q2_avg_pm25_by_station",
        "title": "2. Average PM2.5 by Station",
        "description": "Compares PM2.5 concentrations and standard deviation across stations.",
        "sql": """SELECT Station,
       ROUND(AVG(`PM2.5`), 2) AS avg_pm25,
       ROUND(STDDEV(`PM2.5`), 2) AS std_pm25,
       ROUND(MAX(`PM2.5`), 2) AS max_pm25
FROM air_quality
GROUP BY Station
ORDER BY avg_pm25 DESC""",
    },
    {
        "id": "q3_hourly_aqi_averages",
        "title": "3. Hourly AQI Averages",
        "description": "Aggregates AQI and PM2.5 by hour of day (0-23) to expose diurnal rush-hour patterns.",
        "sql": """SELECT hour_of_day AS hour,
       ROUND(AVG(AQI), 2) AS avg_aqi,
       ROUND(AVG(`PM2.5`), 2) AS avg_pm25,
       ROUND(AVG(NO2), 2) AS avg_no2,
       COUNT(*) AS records
FROM air_quality
GROUP BY hour_of_day
ORDER BY hour_of_day ASC""",
    },
    {
        "id": "q4_daily_aqi_averages",
        "title": "4. Daily AQI Averages",
        "description": "Computes daily mean AQI and PM2.5 time series across Bengaluru.",
        "sql": """SELECT obs_date AS date,
       ROUND(AVG(AQI), 2) AS avg_aqi,
       ROUND(AVG(`PM2.5`), 2) AS avg_pm25,
       ROUND(AVG(PM10), 2) AS avg_pm10,
       COUNT(*) AS records
FROM air_quality
GROUP BY obs_date
ORDER BY obs_date ASC""",
    },
    {
        "id": "q5_monthly_pollutant_averages",
        "title": "5. Monthly Pollutant Averages",
        "description": "Aggregates monthly average concentrations across all pollutants.",
        "sql": """SELECT obs_month AS month,
       ROUND(AVG(AQI), 2) AS avg_aqi,
       ROUND(AVG(`PM2.5`), 2) AS avg_pm25,
       ROUND(AVG(PM10), 2) AS avg_pm10,
       ROUND(AVG(NO2), 2) AS avg_no2,
       ROUND(AVG(SO2), 2) AS avg_so2,
       ROUND(AVG(O3), 2) AS avg_o3
FROM air_quality
GROUP BY obs_month
ORDER BY obs_month ASC""",
    },
    {
        "id": "q6_highest_pollution_stations",
        "title": "6. Highest Pollution Stations",
        "description": "Ranks stations by composite pollution severity and poor-AQI hours (AQI > 100).",
        "sql": """SELECT Station,
       ROUND(AVG(AQI), 2) AS avg_aqi,
       ROUND(AVG(`PM2.5`), 2) AS avg_pm25,
       SUM(CASE WHEN AQI > 100 THEN 1 ELSE 0 END) AS elevated_aqi_hours,
       COUNT(*) AS total_hours
FROM air_quality
GROUP BY Station
ORDER BY avg_aqi DESC, elevated_aqi_hours DESC""",
    },
    {
        "id": "q7_pollutant_wise_aggregation",
        "title": "7. Pollutant-Wise Aggregation",
        "description": "City-wide summary statistics (mean, min, max) for each measured parameter.",
        "sql": """SELECT 'PM2.5' AS pollutant, ROUND(AVG(`PM2.5`), 2) AS mean_val, ROUND(MIN(`PM2.5`), 2) AS min_val, ROUND(MAX(`PM2.5`), 2) AS max_val FROM air_quality
UNION ALL
SELECT 'PM10' AS pollutant, ROUND(AVG(PM10), 2), ROUND(MIN(PM10), 2), ROUND(MAX(PM10), 2) FROM air_quality
UNION ALL
SELECT 'NO2' AS pollutant, ROUND(AVG(NO2), 2), ROUND(MIN(NO2), 2), ROUND(MAX(NO2), 2) FROM air_quality
UNION ALL
SELECT 'SO2' AS pollutant, ROUND(AVG(SO2), 2), ROUND(MIN(SO2), 2), ROUND(MAX(SO2), 2) FROM air_quality
UNION ALL
SELECT 'O3' AS pollutant, ROUND(AVG(O3), 2), ROUND(MIN(O3), 2), ROUND(MAX(O3), 2) FROM air_quality
UNION ALL
SELECT 'AQI' AS pollutant, ROUND(AVG(AQI), 2), ROUND(MIN(AQI), 2), ROUND(MAX(AQI), 2) FROM air_quality""",
    },
    {
        "id": "q8_missing_value_analysis",
        "title": "8. Missing-Value Analysis",
        "description": "Audits null / missing counts across key fields in the processed Spark table.",
        "sql": """SELECT COUNT(*) AS total_records,
       SUM(CASE WHEN `PM2.5` IS NULL THEN 1 ELSE 0 END) AS missing_pm25,
       SUM(CASE WHEN PM10 IS NULL THEN 1 ELSE 0 END) AS missing_pm10,
       SUM(CASE WHEN NO2 IS NULL THEN 1 ELSE 0 END) AS missing_no2,
       SUM(CASE WHEN SO2 IS NULL THEN 1 ELSE 0 END) AS missing_so2,
       SUM(CASE WHEN O3 IS NULL THEN 1 ELSE 0 END) AS missing_o3,
       SUM(CASE WHEN AQI IS NULL THEN 1 ELSE 0 END) AS missing_aqi
FROM air_quality""",
    },
    {
        "id": "q9_station_wise_record_counts",
        "title": "9. Station-Wise Record Counts",
        "description": "Counts observations, earliest timestamp, and latest timestamp per station.",
        "sql": """SELECT Station,
       COUNT(*) AS record_count,
       MIN(Timestamp) AS first_observation,
       MAX(Timestamp) AS last_observation
FROM air_quality
GROUP BY Station
ORDER BY record_count DESC""",
    },
    {
        "id": "q10_high_pollution_observations",
        "title": "10. High-Pollution Observations",
        "description": "Lists top 25 highest-AQI hourly episodes recorded across stations.",
        "sql": """SELECT Timestamp,
       Station,
       ROUND(AQI, 2) AS AQI,
       ROUND(`PM2.5`, 2) AS PM25,
       ROUND(PM10, 2) AS PM10,
       ROUND(NO2, 2) AS NO2
FROM air_quality
WHERE AQI IS NOT NULL
ORDER BY AQI DESC
LIMIT 25""",
    },
]


def _get_or_create_spark_session():
    """Initialize local PySpark SparkSession using JDK 17 when available."""
    if Path(settings.java_home).exists():
        os.environ["JAVA_HOME"] = settings.java_home
        java_bin = str(Path(settings.java_home) / "bin")
        if java_bin not in os.environ.get("PATH", ""):
            os.environ["PATH"] = java_bin + os.pathsep + os.environ.get("PATH", "")

    # Clear stale/broken system SPARK_HOME so PySpark uses its bundled Spark distribution
    spark_home = os.environ.get("SPARK_HOME")
    if spark_home and not (Path(spark_home) / "bin" / "spark-submit.cmd").exists():
        logger.warning("Ignoring invalid SPARK_HOME='%s' (missing bin/spark-submit.cmd); using bundled PySpark.", spark_home)
        os.environ.pop("SPARK_HOME", None)

    os.environ["PYSPARK_PYTHON"] = sys.executable
    os.environ["PYSPARK_DRIVER_PYTHON"] = sys.executable

    from pyspark.sql import SparkSession

    spark = (
        SparkSession.builder.appName(settings.spark_app_name)
        .master(settings.spark_master)
        .config("spark.ui.enabled", "false")
        .config("spark.sql.execution.arrow.pyspark.enabled", "false")
        .config("spark.driver.memory", "2g")
        .config("spark.sql.session.timeZone", "UTC")
        .getOrCreate()
    )
    spark.sparkContext.setLogLevel("ERROR")
    return spark


def _serialize_rows(rows: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    cleaned: List[Dict[str, Any]] = []
    for r in rows:
        item: Dict[str, Any] = {}
        for k, v in r.items():
            if pd.isna(v):
                item[k] = None
            elif hasattr(v, "isoformat"):
                item[k] = v.isoformat()
            elif isinstance(v, (int, float, str, bool)) or v is None:
                item[k] = v
            else:
                item[k] = str(v)
        cleaned.append(item)
    return cleaned


def _execute_fallback_queries(df: pd.DataFrame) -> List[Dict[str, Any]]:
    """Lightweight Pandas fallback if JVM/Spark cannot initialize in a restricted environment."""
    results: List[Dict[str, Any]] = []

    q1 = (
        df.groupby("Station", as_index=False)
        .agg(
            avg_aqi=("AQI", "mean"),
            min_aqi=("AQI", "min"),
            max_aqi=("AQI", "max"),
            observations=("AQI", "count"),
        )
        .sort_values("avg_aqi", ascending=False)
        .round(2)
    )
    q2 = (
        df.groupby("Station", as_index=False)
        .agg(
            avg_pm25=("PM2.5", "mean"),
            std_pm25=("PM2.5", "std"),
            max_pm25=("PM2.5", "max"),
        )
        .sort_values("avg_pm25", ascending=False)
        .round(2)
    )
    q3 = (
        df.groupby("hour_of_day", as_index=False)
        .agg(
            avg_aqi=("AQI", "mean"),
            avg_pm25=("PM2.5", "mean"),
            avg_no2=("NO2", "mean"),
            records=("AQI", "count"),
        )
        .rename(columns={"hour_of_day": "hour"})
        .sort_values("hour")
        .round(2)
    )
    q4 = (
        df.groupby("obs_date", as_index=False)
        .agg(
            avg_aqi=("AQI", "mean"),
            avg_pm25=("PM2.5", "mean"),
            avg_pm10=("PM10", "mean"),
            records=("AQI", "count"),
        )
        .rename(columns={"obs_date": "date"})
        .sort_values("date")
        .round(2)
    )
    q5 = (
        df.groupby("obs_month", as_index=False)
        .agg(
            avg_aqi=("AQI", "mean"),
            avg_pm25=("PM2.5", "mean"),
            avg_pm10=("PM10", "mean"),
            avg_no2=("NO2", "mean"),
            avg_so2=("SO2", "mean"),
            avg_o3=("O3", "mean"),
        )
        .rename(columns={"obs_month": "month"})
        .sort_values("month")
        .round(2)
    )
    q6 = (
        df.assign(elevated=(df["AQI"] > 100).astype(int))
        .groupby("Station", as_index=False)
        .agg(
            avg_aqi=("AQI", "mean"),
            avg_pm25=("PM2.5", "mean"),
            elevated_aqi_hours=("elevated", "sum"),
            total_hours=("AQI", "count"),
        )
        .sort_values(["avg_aqi", "elevated_aqi_hours"], ascending=[False, False])
        .round(2)
    )
    q7 = pd.DataFrame(
        [
            {
                "pollutant": col,
                "mean_val": round(float(df[col].mean()), 2) if df[col].notna().any() else None,
                "min_val": round(float(df[col].min()), 2) if df[col].notna().any() else None,
                "max_val": round(float(df[col].max()), 2) if df[col].notna().any() else None,
            }
            for col in ["PM2.5", "PM10", "NO2", "SO2", "O3", "AQI"]
        ]
    )
    q8 = pd.DataFrame(
        [
            {
                "total_records": int(len(df)),
                "missing_pm25": int(df["PM2.5"].isna().sum()),
                "missing_pm10": int(df["PM10"].isna().sum()),
                "missing_no2": int(df["NO2"].isna().sum()),
                "missing_so2": int(df["SO2"].isna().sum()),
                "missing_o3": int(df["O3"].isna().sum()),
                "missing_aqi": int(df["AQI"].isna().sum()),
            }
        ]
    )
    q9 = (
        df.groupby("Station", as_index=False)
        .agg(
            record_count=("Timestamp", "count"),
            first_observation=("Timestamp", "min"),
            last_observation=("Timestamp", "max"),
        )
        .sort_values("record_count", ascending=False)
    )
    q10 = (
        df[["Timestamp", "Station", "AQI", "PM2.5", "PM10", "NO2"]]
        .dropna(subset=["AQI"])
        .sort_values("AQI", ascending=False)
        .head(25)
        .rename(columns={"PM2.5": "PM25"})
        .round(2)
    )

    frames = [q1, q2, q3, q4, q5, q6, q7, q8, q9, q10]
    for meta, frame in zip(SPARK_QUERIES_META, frames):
        rows = _serialize_rows(frame.to_dict(orient="records"))
        results.append(
            {
                "id": meta["id"],
                "title": meta["title"],
                "description": meta["description"],
                "sql": meta["sql"],
                "row_count": len(rows),
                "rows": rows[:200],
            }
        )
    return results


def run_spark_pipeline(dataset_id: Optional[str] = None) -> Dict[str, Any]:
    """Execute end-to-end Big Data processing pipeline using PySpark DataFrames & Spark SQL."""
    start_time = time.perf_counter()
    record = resolve_dataset_record(dataset_id)
    ds_id = record["id"]

    # Ensure cleaned CSV exists before Spark processing
    if not record.get("cleaned_csv_path") or not Path(record["cleaned_csv_path"]).exists():
        cleaning_summary = clean_dataset(ds_id)
        record = get_dataset_by_id(ds_id)
    else:
        cleaning_summary = (
            json.loads(record["cleaning_report_json"])
            if record.get("cleaning_report_json")
            else {}
        )

    cleaned_csv_path = Path(record["cleaned_csv_path"])
    parquet_path = PROCESSED_DIR / f"{ds_id}_processed.parquet"

    engine_name = "Apache PySpark (Spark SQL)"
    spark_active = True
    fallback_reason: Optional[str] = None
    parquet_write_note = "Written directly by PySpark"
    query_results: List[Dict[str, Any]] = []

    try:
        spark = _get_or_create_spark_session()
        from pyspark.sql import functions as F

        sdf = spark.read.option("header", "true").option("inferSchema", "true").csv(str(cleaned_csv_path))

        # Distributed PySpark transformations: timestamp casting, time features, AQI category
        sdf = (
            sdf.withColumn("ts", F.to_timestamp(F.col("Timestamp")))
            .withColumn("hour_of_day", F.hour(F.col("ts")))
            .withColumn("obs_date", F.date_format(F.col("ts"), "yyyy-MM-dd"))
            .withColumn("obs_month", F.date_format(F.col("ts"), "yyyy-MM"))
            .withColumn("day_of_week", F.date_format(F.col("ts"), "EEEE"))
            .withColumn(
                "aqi_category",
                F.when(F.col("AQI") <= 50, "Good")
                .when(F.col("AQI") <= 100, "Satisfactory")
                .when(F.col("AQI") <= 200, "Moderate")
                .when(F.col("AQI") <= 300, "Poor")
                .when(F.col("AQI") <= 400, "Very Poor")
                .otherwise("Severe"),
            )
            .drop("ts")
        )

        sdf.createOrReplaceTempView("air_quality")
        records_processed = int(sdf.count())
        stations_count = int(sdf.select("Station").distinct().count())

        # Execute all 10 Spark SQL queries
        for meta in SPARK_QUERIES_META:
            q_df = spark.sql(meta["sql"])
            collected = [row.asDict() for row in q_df.limit(200).collect()]
            rows = _serialize_rows(collected)
            query_results.append(
                {
                    "id": meta["id"],
                    "title": meta["title"],
                    "description": meta["description"],
                    "sql": meta["sql"],
                    "row_count": len(rows),
                    "rows": rows,
                }
            )

        # Write Parquet output (handle Windows Hadoop winutils absence transparently)
        try:
            sdf.write.mode("overwrite").parquet(str(parquet_path))
        except Exception as pq_exc:
            logger.warning("PySpark native Parquet write failed on Windows (%s); persisting Parquet via PyArrow.", pq_exc)
            if parquet_path.is_dir():
                shutil.rmtree(parquet_path, ignore_errors=True)
            parquet_write_note = "Spark-transformed DataFrame persisted to Parquet via PyArrow (Windows winutils not installed)"
            sdf.toPandas().to_parquet(parquet_path, index=False)

    except Exception as exc:
        spark_active = False
        engine_name = "Lightweight Pandas Fallback (Spark Unavailable)"
        fallback_reason = str(exc)
        logger.warning("PySpark initialization/execution failed (%s). Using labelled Pandas fallback.", exc)

        df = pd.read_csv(cleaned_csv_path)
        ts = pd.to_datetime(df["Timestamp"], errors="coerce")
        df["hour_of_day"] = ts.dt.hour
        df["obs_date"] = ts.dt.strftime("%Y-%m-%d")
        df["obs_month"] = ts.dt.strftime("%Y-%m")
        df["day_of_week"] = ts.dt.day_name()
        df["aqi_category"] = pd.cut(
            df["AQI"].fillna(0),
            bins=[-1, 50, 100, 200, 300, 400, 10000],
            labels=["Good", "Satisfactory", "Moderate", "Poor", "Very Poor", "Severe"],
        ).astype(str)

        records_processed = int(len(df))
        stations_count = int(df["Station"].nunique())
        query_results = _execute_fallback_queries(df)
        if parquet_path.is_dir():
            shutil.rmtree(parquet_path, ignore_errors=True)
        df.to_parquet(parquet_path, index=False)
        parquet_write_note = "Written via PyArrow fallback"

    duration = round(time.perf_counter() - start_time, 3)

    record["parquet_path"] = str(parquet_path)
    record["status"] = "spark_processed"
    upsert_dataset(record)

    job_id = f"job_{uuid.uuid4().hex[:10]}"
    status_label = "completed_pyspark" if spark_active else "completed_fallback"

    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO processing_jobs (
                id, dataset_id, engine, status, records_processed,
                stations_count, duration_seconds, cleaning_summary_json,
                spark_queries_json, error_message, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                job_id,
                ds_id,
                engine_name,
                status_label,
                records_processed,
                stations_count,
                duration,
                json.dumps(cleaning_summary),
                json.dumps(query_results),
                fallback_reason,
                utc_now_iso(),
            ),
        )

    logger.info(
        "Big Data pipeline completed for %s via %s in %.2fs (%d records)",
        ds_id,
        engine_name,
        duration,
        records_processed,
    )

    return {
        "job_id": job_id,
        "dataset_id": ds_id,
        "engine": engine_name,
        "spark_active": spark_active,
        "status": status_label,
        "records_processed": records_processed,
        "stations_count": stations_count,
        "duration_seconds": duration,
        "parquet_path": str(parquet_path.name),
        "parquet_write_note": parquet_write_note,
        "cleaning_summary": cleaning_summary,
        "spark_queries": query_results,
        "error_message": fallback_reason,
        "pipeline_stages": [
            {"stage": "Raw Dataset", "status": "completed", "detail": f"{cleaning_summary.get('original_rows', records_processed)} raw records"},
            {"stage": "Data Collection & Consolidation", "status": "completed", "detail": f"{stations_count} stations merged"},
            {"stage": "Data Cleaning & Preprocessing", "status": "completed", "detail": f"{cleaning_summary.get('duplicates_removed', 0)} duplicates removed, {cleaning_summary.get('missing_values_handled', 0)} missing handled"},
            {"stage": "PySpark DataFrames", "status": "completed" if spark_active else "fallback", "detail": engine_name},
            {"stage": "Spark SQL Analytics", "status": "completed" if spark_active else "fallback", "detail": f"{len(query_results)} analytical SQL queries executed"},
            {"stage": "Parquet Analytical Storage", "status": "completed", "detail": parquet_path.name},
            {"stage": "Visualization & Forecasting", "status": "completed", "detail": "Ready across all dashboard modules"},
        ],
    }


def get_latest_processing_status(dataset_id: Optional[str] = None) -> Dict[str, Any]:
    record = resolve_dataset_record(dataset_id)
    ds_id = record["id"]

    with get_connection() as conn:
        row = conn.execute(
            "SELECT * FROM processing_jobs WHERE dataset_id = ? ORDER BY created_at DESC LIMIT 1",
            (ds_id,),
        ).fetchone()

    if not row:
        return {
            "dataset_id": ds_id,
            "dataset_name": record["name"],
            "is_demo": bool(record["is_demo"]),
            "status": "not_run",
            "spark_active": False,
            "engine": "Not executed yet",
            "records_processed": 0,
            "stations_count": record.get("stations_count", 0),
            "duration_seconds": 0.0,
            "cleaning_summary": json.loads(record["cleaning_report_json"]) if record.get("cleaning_report_json") else None,
            "spark_queries": [],
            "error_message": None,
            "pipeline_stages": [
                {"stage": "Raw Dataset", "status": "completed", "detail": f"{record.get('original_rows', 0)} rows"},
                {"stage": "Data Cleaning & Preprocessing", "status": "completed" if record.get("cleaned_csv_path") else "pending", "detail": "Cleaned CSV" if record.get("cleaned_csv_path") else "Pending"},
                {"stage": "PySpark DataFrames", "status": "pending", "detail": "Click 'Run Big Data Pipeline'"},
                {"stage": "Spark SQL Analytics", "status": "pending", "detail": "10 analytical queries ready"},
                {"stage": "Parquet Analytical Storage", "status": "pending", "detail": "Awaiting Spark job"},
            ],
        }

    data = dict(row)
    spark_active = data["status"] == "completed_pyspark"
    cleaning_summary = json.loads(data["cleaning_summary_json"]) if data.get("cleaning_summary_json") else {}
    queries = json.loads(data["spark_queries_json"]) if data.get("spark_queries_json") else []

    return {
        "job_id": data["id"],
        "dataset_id": ds_id,
        "dataset_name": record["name"],
        "is_demo": bool(record["is_demo"]),
        "engine": data["engine"],
        "spark_active": spark_active,
        "status": data["status"],
        "records_processed": data["records_processed"],
        "stations_count": data["stations_count"],
        "duration_seconds": data["duration_seconds"],
        "cleaning_summary": cleaning_summary,
        "spark_queries": queries,
        "error_message": data.get("error_message"),
        "created_at": data["created_at"],
        "pipeline_stages": [
            {"stage": "Raw Dataset", "status": "completed", "detail": f"{cleaning_summary.get('original_rows', data['records_processed'])} raw records"},
            {"stage": "Data Collection & Consolidation", "status": "completed", "detail": f"{data['stations_count']} stations merged"},
            {"stage": "Data Cleaning & Preprocessing", "status": "completed", "detail": f"{cleaning_summary.get('duplicates_removed', 0)} duplicates removed, {cleaning_summary.get('missing_values_handled', 0)} missing handled"},
            {"stage": "PySpark DataFrames", "status": "completed" if spark_active else "fallback", "detail": data["engine"]},
            {"stage": "Spark SQL Analytics", "status": "completed" if spark_active else "fallback", "detail": f"{len(queries)} analytical SQL queries executed"},
            {"stage": "Parquet Analytical Storage", "status": "completed", "detail": Path(record["parquet_path"]).name if record.get("parquet_path") else "Processed"},
            {"stage": "Visualization & Forecasting", "status": "completed", "detail": "Connected to all dashboard views"},
        ],
    }
