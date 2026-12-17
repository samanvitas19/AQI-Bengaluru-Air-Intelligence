const API_BASE = import.meta.env.VITE_API_URL || '/api';

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, options);
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const err = await res.json();
      detail = err.detail || err.message || detail;
    } catch {
      // ignore json parse failure
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export function buildQuery(params: Record<string, string | number | undefined | null>): string {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      sp.set(k, String(v));
    }
  });
  const q = sp.toString();
  return q ? `?${q}` : '';
}

export const api = {
  baseUrl: API_BASE,
  health: () => request<{ status: string; service: string; version: string }>('/health'),

  // Dataset Management
  datasetOverview: (datasetId?: string) =>
    request<any>(`/dataset/overview${buildQuery({ dataset_id: datasetId })}`),

  uploadDatasets: async (files: File[], datasetName?: string, autoProcess = false) => {
    const form = new FormData();
    files.forEach((f) => form.append('files', f));
    if (datasetName) form.append('dataset_name', datasetName);
    form.append('auto_process', String(autoProcess));
    return request<any>('/dataset/upload', { method: 'POST', body: form });
  },

  loadDemoDataset: (runPipeline = true) =>
    request<any>(`/dataset/load-demo${buildQuery({ run_pipeline: String(runPipeline) })}`, {
      method: 'POST',
    }),

  activateDataset: (datasetId: string) =>
    request<any>(`/dataset/activate/${datasetId}`, { method: 'POST' }),

  previewDataset: (params: {
    dataset_id?: string;
    stage?: string;
    page?: number;
    page_size?: number;
    station?: string;
    search?: string;
    sort_by?: string;
    sort_dir?: string;
  }) => request<any>(`/dataset/preview${buildQuery(params)}`),

  cleanDataset: (payload: {
    dataset_id?: string;
    missing_strategy: string;
    remove_duplicates: boolean;
    standardize_stations: boolean;
    compute_missing_aqi: boolean;
  }) =>
    request<any>('/dataset/clean', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  datasetQuality: (datasetId?: string) =>
    request<any>(`/dataset/quality${buildQuery({ dataset_id: datasetId })}`),

  // Dashboard
  dashboardOverview: (params: {
    dataset_id?: string;
    station?: string;
    start_date?: string;
    end_date?: string;
    pollutant?: string;
  }) => request<any>(`/dashboard/overview${buildQuery(params)}`),

  // Big Data Processing (PySpark)
  processingStatus: (datasetId?: string) =>
    request<any>(`/processing/status${buildQuery({ dataset_id: datasetId })}`),

  runProcessing: (datasetId?: string) =>
    request<any>('/processing/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dataset_id: datasetId || null }),
    }),

  // Analytics
  temporalAnalytics: (params: {
    dataset_id?: string;
    metric?: string;
    station?: string;
    start_date?: string;
    end_date?: string;
  }) => request<any>(`/analytics/temporal${buildQuery(params)}`),

  spatialAnalytics: (params: {
    dataset_id?: string;
    station?: string;
    start_date?: string;
    end_date?: string;
  }) => request<any>(`/analytics/spatial${buildQuery(params)}`),

  pollutantAnalytics: (params: {
    dataset_id?: string;
    station?: string;
    start_date?: string;
    end_date?: string;
  }) => request<any>(`/analytics/pollutants${buildQuery(params)}`),

  runAnomalies: (payload: {
    dataset_id?: string;
    target: string;
    method: string;
    iqr_multiplier: number;
    z_threshold: number;
    station?: string;
    start_date?: string;
    end_date?: string;
  }) =>
    request<any>('/analytics/anomalies', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  // Forecasting
  runForecast: (payload: {
    dataset_id?: string;
    target: string;
    station?: string;
    horizon_hours: number;
    model_name: string;
    window_size: number;
    test_ratio: number;
  }) =>
    request<any>('/forecast/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  // Insights & Reports
  insights: (datasetId?: string) =>
    request<any>(`/reports/insights${buildQuery({ dataset_id: datasetId })}`),

  generateReport: (payload: { dataset_id?: string; format: string }) =>
    request<any>('/reports/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  listReports: (datasetId?: string) =>
    request<any>(`/reports/list${buildQuery({ dataset_id: datasetId })}`),
};
