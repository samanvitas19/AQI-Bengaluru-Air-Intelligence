# Bengaluru Air Quality Analysis and Forecasting Using Big Data Analytics

**Academic Big Data Analytics (BDA) Project**  
**Department of Artificial Intelligence and Data Science**  
**BMS College of Engineering, Bengaluru**

---

## 1. Project Introduction

**Bengaluru Air Intelligence** is an end-to-end Big Data Analytics and forecasting platform designed to ingest, validate, clean, process, analyze, detect anomalies in, and forecast multi-station hourly air-quality observations across Bengaluru.

## 2. Problem Statement

Bengaluru's Continuous Ambient Air Quality Monitoring Stations (CAAQMS) operated by KSPCB and CPCB generate large, time-dependent multi-pollutant datasets. Inspecting raw spreadsheets manually makes it difficult to uncover cross-station disparities, diurnal/seasonal patterns, pollutant drivers of poor AQI, sudden pollution spikes, and short-term future trends.

## 3. Objectives

1. **Temporal Analysis:** Identify hourly, daily, weekly, monthly, seasonal, and weekday-vs-weekend air-quality patterns.
2. **Spatial Comparison:** Compare pollution profiles and rankings across Bengaluru monitoring stations.
3. **Pollutant–AQI Relationships:** Quantify correlations between `PM2.5`, `PM10`, `NO2`, `SO2`, `O3`, and `AQI`.
4. **Anomaly Detection:** Automatically detect statistical pollution spikes using configurable IQR and Z-score methods.
5. **PM2.5 & AQI Forecasting:** Provide transparent, evaluated baseline and autoregressive lag forecasting with out-of-sample metrics.

## 4. Research Questions

| ID | Research Question | Implementing Module |
|---|---|---|
| **RQ1** | How does air quality vary across different locations in Bengaluru? | Spatial Analysis & Spark SQL Q1, Q2, Q6 |
| **RQ2** | How does air quality vary by hour, day and season? | Temporal Analysis & Spark SQL Q3, Q4, Q5 |
| **RQ3** | Which pollutants contribute to poor AQI? | Pollutant & Correlation Analysis |
| **RQ4** | Can abnormal pollution spikes be detected automatically? | Anomaly Detection (IQR / Z-Score) |
| **RQ5** | Can future PM2.5 levels or AQI be forecasted? | Forecasting (Moving Average, Persistence, Ridge Lag) |

## 5. Dataset Description & Obtaining Real Data

The platform supports multi-station hourly CSV files from **CPCB (Central Pollution Control Board)** / **KSPCB (Karnataka State Pollution Control Board)** covering stations such as *Jayanagar, Bapuji Nagar, BTM Layout, Hebbal, Peenya, Central Silk Board*, and others.

Supported fields: `Timestamp`, `Station`, `PM2.5`, `PM10`, `NO2`, `SO2`, `O3`, `AQI` (and optional `Latitude`, `Longitude`).

### How to Upload Real CPCB / KSPCB Data
1. Export hourly Bengaluru station CSVs manually from the official CPCB Central Control Room (CCR) or KSPCB CAAQMS portal.
2. Open **Dataset Management** in the UI and upload one or multiple station CSV files together (they are automatically validated, normalized, and consolidated).
3. Download `bengaluru_aq_template.csv` directly from the UI (`GET /api/dataset/template`) for the expected column layout.
4. For testing/demonstration when real CSVs are unavailable, click **Load Synthetic DEMO Data** (`POST /api/dataset/load-demo`). All synthetic data is prominently flagged with a **DEMO DATA** banner and never presented as real CPCB observations.

## 6. System Architecture

```text
React + TypeScript + Tailwind UI (Vite)
        │  REST / JSON / Multipart CSV
        ▼
FastAPI Backend (Pydantic validation, CORS, Swagger)
        │
        ├──► Ingestion & Preprocessing (Pandas / NumPy / CPCB NAQI sub-index)
        ├──► Apache PySpark & Spark SQL Engine (10 analytical SQL queries + Parquet)
        ├──► Statistical & ML Services (IQR/Z-Score, Pearson Corr, Scikit-learn Ridge/Baselines)
        └──► Storage Layer (Raw CSV, Processed Parquet, SQLite Metadata, ReportLab PDF/XLSX)
```

## 7. Technologies Used

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS v4, Recharts, Framer Motion, Lucide React, React Router v7
- **Backend:** Python 3.13, FastAPI, Uvicorn, Pandas, NumPy, Scikit-learn, ReportLab, OpenPyXL, PyArrow
- **Big Data Engine:** Apache Spark (`pyspark`), Spark SQL, Apache Parquet
- **Database:** SQLite (`backend/data/bengaluru_aq.db`)

## 8. Project Folder Structure

```text
hi/
├── backend/
│   ├── app/
│   │   ├── api/routes/          # dataset, dashboard, processing, analytics, forecasting, reports
│   │   ├── core/                # config, logging
│   │   ├── database/            # SQLite initialization & persistence helpers
│   │   ├── schemas/             # Pydantic request/response models
│   │   ├── services/            # ingestion, preprocessing, spark_engine, analytics, anomaly, forecasting, reports
│   │   └── main.py              # FastAPI app & Swagger docs
│   ├── data/
│   │   ├── raw/                 # Consolidated raw CSV uploads
│   │   ├── processed/           # Cleaned CSVs & Spark-processed Parquet files
│   │   ├── sample/              # CSV template & optional demo CSV
│   │   └── reports/             # Generated PDF, CSV, and Excel reports
│   └── requirements.txt
├── bengaluru-aq-analytics/      # React + Vite + TypeScript frontend
│   ├── src/
│   │   ├── api/client.ts        # Typed API client
│   │   ├── components/          # Layout, UI cards, Skeletons, Toasts
│   │   ├── pages/               # All 10 dashboard modules
│   │   └── types/               # TypeScript interfaces
│   └── package.json
├── .env.example
├── run_backend.ps1
├── run_frontend.ps1
└── README.md
```

## 9. Setup Instructions

### Prerequisites
- Python 3.11+ (tested on Python 3.13.4)
- Node.js 18+ (tested on Node v22.16.0)
- Java JDK 17 (recommended for PySpark 4.x; configured via `JAVA_HOME`, e.g., `C:\Program Files\Java\jdk-17`)

### Backend & PySpark Setup
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt
```
*Note on Windows PySpark:* The backend automatically configures `JAVA_HOME` (JDK 17) and ignores broken system `SPARK_HOME` entries so bundled PySpark runs cleanly. If Hadoop `winutils.exe` is absent on Windows when writing Parquet, PySpark executes all DataFrame transforms and all 10 Spark SQL queries in Spark and persists the transformed DataFrame to Parquet via PyArrow. If a JVM cannot initialize on a constrained host, the engine activates a clearly-labelled Pandas fallback.

### Database Initialization
SQLite (`backend/data/bengaluru_aq.db`) and the sample CSV template are initialized automatically on FastAPI startup via the lifespan hook (`init_db()`).

### Frontend Setup
```powershell
cd bengaluru-aq-analytics
npm install
```

## 10. Running the Complete Project

Open two terminals from the project root:

**Terminal 1 — FastAPI + PySpark Backend:**
```powershell
.\run_backend.ps1
# or: cd backend; .\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```
API Swagger docs will be available at `http://127.0.0.1:8000/docs`.

**Terminal 2 — React + Vite Frontend:**
```powershell
.\run_frontend.ps1
# or: cd bengaluru-aq-analytics; npm run dev
```
Open `http://localhost:5173` in your browser.

## 11. API Documentation Summary

- `GET /api/health` — Backend health check
- `POST /api/dataset/upload` — Upload single or multiple station CSVs
- `POST /api/dataset/load-demo` — Load clearly-labeled synthetic DEMO dataset
- `GET /api/dataset/overview` — Active dataset metadata, stations, and dataset list
- `GET /api/dataset/preview` — Paginated, searchable, sortable raw/cleaned data preview
- `POST /api/dataset/clean` — Clean raw dataset and compute quality audit report
- `GET /api/dataset/quality` — Raw & cleaned data quality inspection
- `GET /api/dataset/template` — Download sample CSV template
- `GET /api/dataset/download/csv` & `/parquet` — Download processed datasets
- `GET /api/dashboard/overview` — Filtered KPIs, trends, stations, and recent anomalies
- `POST /api/processing/run` & `GET /api/processing/status` — Run & inspect PySpark + 10 Spark SQL queries
- `GET /api/analytics/temporal` — Hourly, daily, weekly, monthly, seasonal, weekday/weekend analytics
- `GET /api/analytics/spatial` — Station rankings, heatmap matrix, optional coordinate scatter
- `GET /api/analytics/pollutants` & `/correlation` — Distributions, Pearson matrix, scatter pairs
- `POST /api/analytics/anomalies` & `GET /api/analytics/anomalies/download` — IQR/Z-Score spike detection & CSV export
- `POST /api/forecast/run` — Configurable baseline & Ridge lag forecasting with out-of-sample MAE/RMSE/R²
- `GET /api/reports/insights`, `POST /api/reports/generate`, `GET /api/reports/download/{id}` — Automated insights and PDF/CSV/XLSX exports

## 12. Testing Instructions

1. Start the backend and verify `GET http://127.0.0.1:8000/api/health`.
2. In **Dataset Management**, click **Load Synthetic DEMO Data** (or upload real KSPCB/CPCB CSVs).
3. Navigate to **Big Data Processing** and verify **Apache PySpark Active** and all 10 Spark SQL queries return rows.
4. Test filters across **Overview Dashboard**, **Temporal Analysis**, **Spatial Analysis**, and **Pollutant Analysis**.
5. Run **Anomaly Detection** and download the anomaly CSV.
6. Run **Forecasting** with Moving Average, Persistence, and Ridge Lag models and verify held-out MAE/RMSE/R².
7. Export a **PDF Report** and **Excel (.xlsx)** workbook from **Insights & Reports**.

## 13. Limitations & Future Enhancements

- **Limitations:** Statistical anomalies (IQR/Z-score) identify distribution outliers and do not replace official CPCB regulatory compliance checks. Coordinates are plotted only when supplied in uploaded CSVs. Baseline forecasting models rely solely on univariate pollutant history without external meteorological covariates (wind speed, humidity, mixing height).
- **Future Enhancements:** Integrate live CPCB/OpenAQ connectors where permitted, add meteorological covariates to XGBoost/LSTM forecasters, and support multi-node Spark cluster deployment.
