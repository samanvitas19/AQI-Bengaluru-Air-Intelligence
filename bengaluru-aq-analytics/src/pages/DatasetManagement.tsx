import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowUpDown,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Loader2,
  Play,
  Search,
  Sparkles,
  UploadCloud,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../api/client';
import { useToast } from '../components/Toast';
import { Card, DemoNoticeBanner, LoadingSkeleton, PageHeader } from '../components/UI';

interface Props {
  onDatasetChanged: () => void;
}

export const DatasetManagement: React.FC<Props> = ({ onDatasetChanged }) => {
  const { notify } = useToast();
  const [overview, setOverview] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [cleaning, setCleaning] = useState(false);
  const [loadingDemo, setLoadingDemo] = useState(false);

  // Upload state
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [datasetName, setDatasetName] = useState('');
  const [autoProcess, setAutoProcess] = useState(true);

  // Cleaning options
  const [missingStrategy, setMissingStrategy] = useState('interpolate_median');
  const [removeDuplicates, setRemoveDuplicates] = useState(true);
  const [standardizeStations, setStandardizeStations] = useState(true);
  const [computeMissingAqi, setComputeMissingAqi] = useState(true);

  // Preview table state
  const [previewStage, setPreviewStage] = useState<'auto' | 'raw' | 'cleaned'>('auto');
  const [previewPage, setPreviewPage] = useState(1);
  const [previewStation, setPreviewStation] = useState('');
  const [previewSearch, setPreviewSearch] = useState('');
  const [sortBy, setSortBy] = useState('Timestamp');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [previewData, setPreviewData] = useState<any>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const ov = await api.datasetOverview();
      setOverview(ov);
    } catch (err: any) {
      notify(err.message || 'Failed to load dataset overview', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  const loadPreview = useCallback(async () => {
    if (!overview?.has_dataset) return;
    try {
      const res = await api.previewDataset({
        stage: previewStage,
        page: previewPage,
        page_size: 15,
        station: previewStation || undefined,
        search: previewSearch || undefined,
        sort_by: sortBy,
        sort_dir: sortDir,
      });
      setPreviewData(res);
    } catch {
      // ignore if cleaned stage not ready yet
    }
  }, [overview?.has_dataset, previewStage, previewPage, previewStation, previewSearch, sortBy, sortDir]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    loadPreview();
  }, [loadPreview]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFiles.length) {
      notify('Select one or more CSV files first.', 'error');
      return;
    }
    setUploading(true);
    try {
      const res = await api.uploadDatasets(selectedFiles, datasetName || undefined, autoProcess);
      notify(
        `Uploaded ${res.original_rows.toLocaleString()} rows across ${res.stations_detected.length} station(s).`,
        'success'
      );
      setSelectedFiles([]);
      setDatasetName('');
      await loadOverview();
      onDatasetChanged();
    } catch (err: any) {
      notify(err.message || 'Upload failed', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleLoadDemo = async () => {
    setLoadingDemo(true);
    try {
      await api.loadDemoDataset(true);
      notify('Synthetic DEMO dataset loaded, cleaned, and processed via PySpark.', 'success');
      await loadOverview();
      onDatasetChanged();
    } catch (err: any) {
      notify(err.message || 'Failed to load demo dataset', 'error');
    } finally {
      setLoadingDemo(false);
    }
  };

  const handleClean = async () => {
    setCleaning(true);
    try {
      const rep = await api.cleanDataset({
        missing_strategy: missingStrategy,
        remove_duplicates: removeDuplicates,
        standardize_stations: standardizeStations,
        compute_missing_aqi: computeMissingAqi,
      });
      notify(
        `Cleaned dataset: ${rep.original_rows} → ${rep.cleaned_rows} rows (${rep.duplicates_removed} duplicates removed).`,
        'success'
      );
      await loadOverview();
      await loadPreview();
      onDatasetChanged();
    } catch (err: any) {
      notify(err.message || 'Cleaning failed', 'error');
    } finally {
      setCleaning(false);
    }
  };

  const handleActivate = async (id: string) => {
    try {
      await api.activateDataset(id);
      notify('Switched active dataset.', 'success');
      setPreviewPage(1);
      await loadOverview();
      onDatasetChanged();
    } catch (err: any) {
      notify(err.message || 'Could not switch dataset', 'error');
    }
  };

  const toggleSort = (col: string) => {
    if (sortBy === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortDir('asc');
    }
    setPreviewPage(1);
  };

  if (loading && !overview) return <LoadingSkeleton rows={2} />;

  const active = overview?.active_dataset;
  const quality = overview?.quality_report || {};
  const cleaningRep = overview?.cleaning_report;
  const stationChartData = Object.entries(quality?.station_distribution || {}).map(
    ([station, count]) => ({ station, count })
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dataset Management"
        subtitle="Upload single or multiple station CSVs, inspect data quality, clean anomalies, and export Parquet/CSV"
        actions={
          <div className="flex flex-wrap gap-2">
            <a
              href={`${api.baseUrl}/dataset/template`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:border-cyan-500/40 transition"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-cyan-400" />
              Sample CSV Template
            </a>
            <button
              onClick={handleLoadDemo}
              disabled={loadingDemo}
              className="inline-flex items-center gap-1.5 rounded-xl border border-teal-500/40 bg-teal-500/15 px-3 py-2 text-xs font-semibold text-teal-300 hover:bg-teal-500/25 transition disabled:opacity-60"
            >
              {loadingDemo ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              Load Synthetic DEMO Data
            </button>
          </div>
        }
      />

      <DemoNoticeBanner isDemo={active?.is_demo} />

      {/* Upload & Saved Datasets */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <Card
          className="xl:col-span-2"
          title="Upload & Merge Station CSV Datasets"
          subtitle="Supports CPCB/KSPCB hourly CSVs with Timestamp, Station, PM2.5, PM10, NO2, SO2, O3, AQI"
        >
          <form onSubmit={handleUpload} className="space-y-4">
            <label className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-700 hover:border-cyan-500/60 bg-slate-900/50 p-6 cursor-pointer transition">
              <UploadCloud className="h-9 w-9 text-cyan-400 mb-2" />
              <span className="text-sm font-medium text-slate-200">
                Click to select one or multiple CSV files
              </span>
              <span className="text-xs text-slate-400 mt-1">
                Multiple station CSVs are automatically consolidated into a single dataset
              </span>
              <input
                type="file"
                accept=".csv"
                multiple
                className="hidden"
                onChange={(e) => setSelectedFiles(Array.from(e.target.files || []))}
              />
            </label>

            {selectedFiles.length > 0 && (
              <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3 text-xs text-slate-300">
                <div className="font-semibold text-cyan-300 mb-1">
                  Selected {selectedFiles.length} file(s):
                </div>
                <ul className="list-disc pl-5 space-y-0.5">
                  {selectedFiles.map((f, i) => (
                    <li key={i}>
                      {f.name} ({(f.size / 1024).toFixed(1)} KB)
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              <input
                type="text"
                placeholder="Optional dataset label (e.g. KSPCB Jan-Mar 2025)"
                value={datasetName}
                onChange={(e) => setDatasetName(e.target.value)}
                className="rounded-xl border border-slate-700 bg-slate-900/90 px-3 py-2 text-sm text-slate-100 focus:border-cyan-500 focus:outline-none"
              />
              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoProcess}
                  onChange={(e) => setAutoProcess(e.target.checked)}
                  className="rounded border-slate-600 accent-cyan-500"
                />
                Automatically clean & run PySpark pipeline after upload
              </label>
            </div>

            <button
              type="submit"
              disabled={uploading || selectedFiles.length === 0}
              className="inline-flex items-center gap-2 rounded-xl bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400 transition disabled:opacity-50"
            >
              {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <UploadCloud className="h-4 w-4" />}
              {uploading ? 'Uploading & Consolidating...' : 'Upload CSV Dataset'}
            </button>
          </form>
        </Card>

        <Card title="Stored Datasets" subtitle="Persistent SQLite registry">
          {overview?.datasets?.length ? (
            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {overview.datasets.map((d: any) => (
                <div
                  key={d.id}
                  className={`rounded-xl border p-3 text-xs transition ${
                    d.is_active
                      ? 'border-cyan-500/50 bg-cyan-500/10'
                      : 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-semibold text-slate-100 line-clamp-1">{d.name}</div>
                    {d.is_demo && (
                      <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300 shrink-0">
                        DEMO
                      </span>
                    )}
                  </div>
                  <div className="text-slate-400 mt-1">
                    {d.original_rows.toLocaleString()} raw → {d.cleaned_rows.toLocaleString()} clean •{' '}
                    {d.stations_count} stations
                  </div>
                  <div className="mt-2 flex items-center justify-between">
                    <span className="uppercase text-[10px] text-cyan-400 font-medium">{d.status}</span>
                    {!d.is_active ? (
                      <button
                        onClick={() => handleActivate(d.id)}
                        className="rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-700"
                      >
                        Activate
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400 font-medium">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Active
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400 py-8 text-center">No datasets uploaded yet.</p>
          )}
        </Card>
      </div>

      {active && (
        <>
          {/* Quality Audit + Cleaning Controls & Report */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <Card
              title="Preprocessing & Cleaning Configuration"
              subtitle="Configure and execute data validation, deduplication, and imputation"
              right={
                <div className="flex gap-2">
                  <a
                    href={`${api.baseUrl}/dataset/download/csv`}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200 hover:border-cyan-500/40"
                  >
                    <Download className="h-3.5 w-3.5 text-emerald-400" /> Cleaned CSV
                  </a>
                  {active.has_parquet && (
                    <a
                      href={`${api.baseUrl}/dataset/download/parquet`}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200 hover:border-cyan-500/40"
                    >
                      <Download className="h-3.5 w-3.5 text-cyan-400" /> Parquet
                    </a>
                  )}
                </div>
              }
            >
              <div className="space-y-4">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Missing Value Imputation Strategy</label>
                  <select
                    value={missingStrategy}
                    onChange={(e) => setMissingStrategy(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100"
                  >
                    <option value="interpolate_median">Linear Time Interpolation + Station Median (Recommended)</option>
                    <option value="station_median">Station Median Imputation</option>
                    <option value="forward_fill">Forward / Backward Fill per Station</option>
                    <option value="drop_rows">Drop Rows Missing Core Particulate/AQI Values</option>
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  <label className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/60 p-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={removeDuplicates}
                      onChange={(e) => setRemoveDuplicates(e.target.checked)}
                      className="accent-cyan-500"
                    />
                    Remove Duplicates
                  </label>
                  <label className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/60 p-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={standardizeStations}
                      onChange={(e) => setStandardizeStations(e.target.checked)}
                      className="accent-cyan-500"
                    />
                    Standardize Stations
                  </label>
                  <label className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/60 p-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={computeMissingAqi}
                      onChange={(e) => setComputeMissingAqi(e.target.checked)}
                      className="accent-cyan-500"
                    />
                    Compute Missing AQI
                  </label>
                </div>

                <button
                  onClick={handleClean}
                  disabled={cleaning}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400 transition disabled:opacity-60"
                >
                  {cleaning ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                  {cleaning ? 'Cleaning Dataset...' : 'Run Data Cleaning'}
                </button>

                {cleaningRep && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-2 border-t border-slate-800 text-xs">
                    <div className="rounded-xl bg-slate-900/80 p-2.5 border border-slate-800">
                      <div className="text-slate-400">Original Records</div>
                      <div className="text-base font-bold text-white">{cleaningRep.original_rows.toLocaleString()}</div>
                    </div>
                    <div className="rounded-xl bg-slate-900/80 p-2.5 border border-slate-800">
                      <div className="text-slate-400">Cleaned Records</div>
                      <div className="text-base font-bold text-emerald-400">{cleaningRep.cleaned_rows.toLocaleString()}</div>
                    </div>
                    <div className="rounded-xl bg-slate-900/80 p-2.5 border border-slate-800">
                      <div className="text-slate-400">Missing Handled</div>
                      <div className="text-base font-bold text-cyan-400">{cleaningRep.missing_values_handled}</div>
                    </div>
                    <div className="rounded-xl bg-slate-900/80 p-2.5 border border-slate-800">
                      <div className="text-slate-400">Duplicates Removed</div>
                      <div className="text-base font-bold text-amber-300">{cleaningRep.duplicates_removed}</div>
                    </div>
                    <div className="rounded-xl bg-slate-900/80 p-2.5 border border-slate-800">
                      <div className="text-slate-400">Invalid Timestamps / Neg</div>
                      <div className="text-base font-bold text-rose-300">
                        {cleaningRep.invalid_timestamps_removed + cleaningRep.negative_values_fixed}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-900/80 p-2.5 border border-slate-800">
                      <div className="text-slate-400">Stations Standardized</div>
                      <div className="text-base font-bold text-teal-300">{cleaningRep.inconsistent_stations_fixed}</div>
                    </div>
                  </div>
                )}
              </div>
            </Card>

            <Card title="Raw Schema, Missingness & Station Distribution" subtitle="Detected column types and raw quality audit">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="max-h-64 overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-800 text-slate-400">
                      <tr>
                        <th className="py-1.5">Column</th>
                        <th className="py-1.5">Dtype</th>
                        <th className="py-1.5 text-right">Raw Missing</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {(quality?.columns || []).map((col: string) => (
                        <tr key={col}>
                          <td className="py-1.5 font-medium text-slate-200">{col}</td>
                          <td className="py-1.5 text-slate-400 font-mono text-[11px]">
                            {quality?.dtypes?.[col] || 'object'}
                          </td>
                          <td className="py-1.5 text-right text-amber-300">
                            {quality?.missing_values?.[col] ?? 0}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={stationChartData} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                      <XAxis type="number" stroke="#64748b" fontSize={10} />
                      <YAxis dataKey="station" type="category" width={100} stroke="#64748b" fontSize={10} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0f172a',
                          borderColor: '#1e293b',
                          borderRadius: 10,
                          fontSize: 11,
                        }}
                      />
                      <Bar dataKey="count" name="Raw Rows" fill="#06b6d4" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </Card>
          </div>

          {/* Interactive Data Preview Table */}
          <Card
            title="Data Inspection Table (Before & After Preprocessing)"
            subtitle={`Showing ${previewData?.stage?.toUpperCase() || 'AUTO'} dataset • ${previewData?.total_rows?.toLocaleString() || 0} matching records`}
            right={
              <div className="inline-flex rounded-xl border border-slate-700 bg-slate-900 p-1 text-xs">
                {(['auto', 'raw', 'cleaned'] as const).map((st) => (
                  <button
                    key={st}
                    onClick={() => {
                      setPreviewStage(st);
                      setPreviewPage(1);
                    }}
                    className={`rounded-lg px-2.5 py-1 capitalize transition ${
                      previewStage === st
                        ? 'bg-cyan-500 text-slate-950 font-semibold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            }
          >
            <div className="flex flex-wrap gap-3 mb-4">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search records..."
                  value={previewSearch}
                  onChange={(e) => {
                    setPreviewSearch(e.target.value);
                    setPreviewPage(1);
                  }}
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 pl-9 pr-3 py-2 text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
                />
              </div>
              <select
                value={previewStation}
                onChange={(e) => {
                  setPreviewStation(e.target.value);
                  setPreviewPage(1);
                }}
                className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100"
              >
                <option value="">All Stations</option>
                {(overview?.stations || []).map((s: string) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 text-slate-400">
                  <tr>
                    {(previewData?.columns || []).map((col: string) => (
                      <th key={col} className="py-2 pr-3 whitespace-nowrap">
                        <button
                          onClick={() => toggleSort(col)}
                          className="inline-flex items-center gap-1 hover:text-cyan-300 transition font-semibold"
                        >
                          {col}
                          <ArrowUpDown className="h-3 w-3 opacity-60" />
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {(previewData?.rows || []).map((row: any, idx: number) => (
                    <tr key={idx} className="hover:bg-slate-800/30">
                      {(previewData?.columns || []).map((col: string) => (
                        <td key={col} className="py-2 pr-3 whitespace-nowrap text-slate-300">
                          {row[col] === null || row[col] === undefined ? (
                            <span className="text-rose-400/80 italic">NULL</span>
                          ) : (
                            String(row[col])
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {previewData && (
              <div className="mt-4 flex items-center justify-between text-xs text-slate-400">
                <span>
                  Page {previewData.page} of {previewData.total_pages}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    disabled={previewPage <= 1}
                    onClick={() => setPreviewPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1 text-slate-300 hover:bg-slate-800 disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" /> Prev
                  </button>
                  <button
                    disabled={previewPage >= previewData.total_pages}
                    onClick={() => setPreviewPage((p) => p + 1)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1 text-slate-300 hover:bg-slate-800 disabled:opacity-40"
                  >
                    Next <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
};
