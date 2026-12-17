export interface DatasetMeta {
  id: string;
  name: string;
  source_type?: string;
  is_demo: boolean;
  is_active?: boolean;
  status: string;
  original_rows: number;
  cleaned_rows: number;
  stations_count: number;
  date_start?: string | null;
  date_end?: string | null;
  source_layer?: string;
  has_cleaned_csv?: boolean;
  has_parquet?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface DatasetOverviewResponse {
  has_dataset: boolean;
  active_dataset: DatasetMeta | null;
  stations: string[];
  quality_report?: Record<string, any>;
  cleaning_report?: Record<string, any> | null;
  datasets: DatasetMeta[];
}

export interface DashboardKPIs {
  total_stations: number;
  total_observations: number;
  avg_pm25: number | null;
  avg_pm10: number | null;
  avg_aqi: number | null;
  highest_aqi: number | null;
  date_start: string;
  date_end: string;
  completeness_pct: number;
}

export interface DashboardOverviewResponse {
  has_dataset: boolean;
  empty?: boolean;
  dataset_id?: string;
  dataset_name?: string;
  is_demo?: boolean;
  status?: string;
  source_layer?: string;
  selected_pollutant?: string;
  message?: string;
  kpis?: DashboardKPIs;
  trends?: Array<{
    date: string;
    aqi: number | null;
    pm25: number | null;
    pm10: number | null;
    selected: number | null;
  }>;
  station_comparison?: Array<{
    Station: string;
    avg_aqi: number | null;
    avg_pm25: number | null;
    avg_pm10: number | null;
    observations: number;
  }>;
  pollutant_distribution?: Array<{
    pollutant: string;
    average: number;
    max: number;
  }>;
  recent_anomalies?: {
    target: string;
    total_anomalies: number;
    anomaly_pct: number;
    threshold_upper: number | null;
    items: Array<{
      timestamp: string;
      station: string;
      pollutant: string;
      value: number;
      severity: string;
      method: string;
    }>;
  };
  dataset_summary?: {
    original_rows: number;
    cleaned_rows: number;
    duplicate_rows_raw: number;
    missing_raw: number;
  };
}

export interface SparkQueryResult {
  id: string;
  title: string;
  description: string;
  sql: string;
  row_count: number;
  rows: Array<Record<string, any>>;
}

export interface PipelineStage {
  stage: string;
  status: string;
  detail: string;
}

export interface ProcessingStatusResponse {
  job_id?: string;
  dataset_id?: string;
  dataset_name?: string;
  is_demo?: boolean;
  engine?: string;
  spark_active: boolean;
  status: string;
  records_processed: number;
  stations_count: number;
  duration_seconds: number;
  parquet_path?: string;
  parquet_write_note?: string;
  cleaning_summary?: Record<string, any> | null;
  spark_queries: SparkQueryResult[];
  error_message?: string | null;
  created_at?: string;
  pipeline_stages: PipelineStage[];
}
