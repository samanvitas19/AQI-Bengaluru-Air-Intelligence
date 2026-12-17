import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Download,
  Info,
  Loader2,
  Play,
  Search,
  ShieldAlert,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api, buildQuery } from '../api/client';
import { useToast } from '../components/Toast';
import {
  Card,
  DemoNoticeBanner,
  EmptyDatasetState,
  LoadingSkeleton,
  PageHeader,
  StatCard,
} from '../components/UI';

interface Props {
  stations: string[];
  onLoadDemo: () => void;
  loadingDemo: boolean;
  refreshKey: number;
}

export const AnomalyDetection: React.FC<Props> = ({
  stations,
  onLoadDemo,
  loadingDemo,
  refreshKey,
}) => {
  const { notify } = useToast();
  const [target, setTarget] = useState('PM2.5');
  const [method, setMethod] = useState('iqr');
  const [iqrMultiplier, setIqrMultiplier] = useState(1.5);
  const [zThreshold, setZThreshold] = useState(3.0);
  const [station, setStation] = useState('');
  const [tableSearch, setTableSearch] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [data, setData] = useState<any>(null);

  const runDetection = useCallback(
    async (showToast = false) => {
      setRunning(true);
      try {
        const res = await api.runAnomalies({
          target,
          method,
          iqr_multiplier: iqrMultiplier,
          z_threshold: zThreshold,
          station: station || undefined,
        });
        setData(res);
        setPage(1);
        if (showToast) {
          notify(
            `Detected ${res.anomalies_count} ${res.target} spikes (${res.anomaly_pct}%) using ${res.method_label}.`,
            'success'
          );
        }
      } catch (err: any) {
        if (!err.message?.includes('No dataset')) {
          notify(err.message || 'Anomaly detection failed', 'error');
        }
        setData(null);
      } finally {
        setLoading(false);
        setRunning(false);
      }
    },
    [target, method, iqrMultiplier, zThreshold, station, notify]
  );

  useEffect(() => {
    runDetection(false);
  }, [runDetection, refreshKey]);

  if (loading && !data) return <LoadingSkeleton rows={2} />;
  if (!data) {
    return (
      <>
        <PageHeader
          title="Anomaly Detection (RQ4)"
          subtitle="Automatic statistical detection of abnormal pollution spikes"
        />
        <EmptyDatasetState onLoadDemo={onLoadDemo} loadingDemo={loadingDemo} />
      </>
    );
  }

  const filteredRows = (data.anomalies || []).filter((a: any) => {
    if (!tableSearch.trim()) return true;
    const q = tableSearch.toLowerCase();
    return (
      a.station.toLowerCase().includes(q) ||
      a.timestamp.toLowerCase().includes(q) ||
      a.severity.toLowerCase().includes(q)
    );
  });
  const pageSize = 12;
  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const pagedRows = filteredRows.slice((page - 1) * pageSize, page * pageSize);

  const downloadUrl = `${api.baseUrl}/analytics/anomalies/download${buildQuery({
    target,
    method,
    iqr_multiplier: iqrMultiplier,
    z_threshold: zThreshold,
    station: station || undefined,
  })}`;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Anomaly Detection (RQ4)"
        subtitle="Configurable statistical pollution-spike detector (IQR & Z-Score)"
        badge={data.method_label}
        actions={
          <div className="flex flex-wrap gap-2">
            <a
              href={downloadUrl}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:border-cyan-500/40"
            >
              <Download className="h-3.5 w-3.5 text-emerald-400" /> Download Anomaly CSV
            </a>
            <button
              onClick={() => runDetection(true)}
              disabled={running}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-400 transition disabled:opacity-60"
            >
              {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
              Detect Anomalies
            </button>
          </div>
        }
      />

      <DemoNoticeBanner isDemo={data.is_demo} />

      {/* Controls */}
      <Card className="!p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] uppercase text-slate-400 mb-1">Target Parameter</label>
            <select
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100"
            >
              <option value="PM2.5">PM2.5</option>
              <option value="PM10">PM10</option>
              <option value="AQI">AQI</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] uppercase text-slate-400 mb-1">Detection Method</label>
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100"
            >
              <option value="iqr">Interquartile Range (IQR — Primary)</option>
              <option value="zscore">Standard Deviation (Z-Score)</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] uppercase text-slate-400 mb-1">
              {method === 'iqr' ? 'IQR Multiplier (k)' : 'Z-Score Threshold'}
            </label>
            {method === 'iqr' ? (
              <input
                type="number"
                step="0.25"
                min="0.5"
                max="4"
                value={iqrMultiplier}
                onChange={(e) => setIqrMultiplier(Number(e.target.value) || 1.5)}
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100"
              />
            ) : (
              <input
                type="number"
                step="0.25"
                min="1.5"
                max="5"
                value={zThreshold}
                onChange={(e) => setZThreshold(Number(e.target.value) || 3.0)}
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100"
              />
            )}
          </div>
          <div>
            <label className="block text-[11px] uppercase text-slate-400 mb-1">Station Filter</label>
            <select
              value={station}
              onChange={(e) => setStation(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100"
            >
              <option value="">All Stations</option>
              {stations.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>
      </Card>

      {/* Important statistical vs regulatory disclaimer */}
      <div className="flex items-start gap-3 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-4 py-3 text-xs text-cyan-100">
        <Info className="h-4 w-4 text-cyan-400 shrink-0 mt-0.5" />
        <span>{data.disclaimer}</span>
      </div>

      {data.empty ? (
        <Card>
          <p className="text-center text-sm text-slate-300 py-8">{data.message}</p>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              label="Total Evaluated"
              value={data.total_checked.toLocaleString()}
              hint={`Valid ${data.target} observations`}
              icon={<Info className="h-4 w-4 text-cyan-400" />}
              accent="cyan"
            />
            <StatCard
              label="Anomalies Detected"
              value={data.anomalies_count.toLocaleString()}
              hint={`${data.anomaly_pct}% of checked records`}
              icon={<AlertTriangle className="h-4 w-4 text-rose-400" />}
              accent="rose"
            />
            <StatCard
              label="Upper Threshold"
              value={data.threshold_upper}
              hint={data.method_label}
              icon={<ShieldAlert className="h-4 w-4 text-amber-400" />}
              accent="amber"
            />
            <StatCard
              label="Distribution IQR / Q3"
              value={`${data.stats?.iqr ?? '—'} / ${data.stats?.q3 ?? '—'}`}
              hint={`Median: ${data.stats?.median ?? '—'} | Max: ${data.stats?.max ?? '—'}`}
              icon={<Info className="h-4 w-4 text-teal-400" />}
              accent="teal"
            />
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <Card
              className="xl:col-span-2"
              title={`Normal vs Anomalous ${data.target} Timeline`}
              subtitle="Sampled normal baseline with statistical spike overlays"
            >
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={data.timeline_series}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="timestamp" stroke="#64748b" fontSize={10} minTickGap={30} />
                    <YAxis stroke="#64748b" fontSize={11} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#0f172a', borderColor: '#1e293b', borderRadius: 12, fontSize: 12 }}
                    />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <ReferenceLine
                      y={data.threshold_upper}
                      stroke="#f59e0b"
                      strokeDasharray="5 4"
                      label={{ value: 'Threshold', fill: '#f59e0b', fontSize: 10 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="normal_value"
                      name="Normal Observations"
                      stroke="#06b6d4"
                      strokeWidth={1.5}
                      dot={false}
                      connectNulls
                    />
                    <Scatter dataKey="anomaly_value" name="Detected Spikes" fill="#f43f5e" />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card
              title="Station-Wise Anomalies"
              subtitle="Spike count across monitoring stations"
            >
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.station_breakdown} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis type="number" stroke="#64748b" fontSize={11} />
                    <YAxis dataKey="Station" type="category" width={105} stroke="#64748b" fontSize={10} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#0f172a', borderColor: '#1e293b', borderRadius: 12, fontSize: 12 }}
                    />
                    <Bar dataKey="anomalies" name="Anomalies" fill="#f43f5e" radius={[0, 5, 5, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          <Card
            title="Detected Anomaly Records"
            subtitle={`Showing ${filteredRows.length} flagged spike record(s) (capped at top 500 in table; export CSV for full list)`}
            right={
              <div className="relative w-60">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Filter by station or severity..."
                  value={tableSearch}
                  onChange={(e) => {
                    setTableSearch(e.target.value);
                    setPage(1);
                  }}
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 pl-8 pr-3 py-1.5 text-xs text-slate-100"
                />
              </div>
            }
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 text-slate-400">
                  <tr>
                    <th className="py-2 pr-3">Timestamp</th>
                    <th className="py-2 pr-3">Station</th>
                    <th className="py-2 pr-3">Target</th>
                    <th className="py-2 pr-3">Value</th>
                    <th className="py-2 pr-3">Threshold</th>
                    <th className="py-2 pr-3">Score</th>
                    <th className="py-2 pr-3">Method</th>
                    <th className="py-2">Severity</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {pagedRows.map((a: any, i: number) => (
                    <tr key={i} className="hover:bg-slate-800/30">
                      <td className="py-2 pr-3 font-mono text-slate-300">{a.timestamp}</td>
                      <td className="py-2 pr-3 font-medium text-white">{a.station}</td>
                      <td className="py-2 pr-3 text-slate-400">{a.pollutant}</td>
                      <td className="py-2 pr-3 font-bold text-rose-300">{a.value}</td>
                      <td className="py-2 pr-3 text-slate-400">{a.threshold}</td>
                      <td className="py-2 pr-3 font-mono text-amber-300">{a.score}</td>
                      <td className="py-2 pr-3 text-slate-400">{a.method}</td>
                      <td className="py-2">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-medium border ${
                            a.severity === 'Extreme Spike'
                              ? 'bg-rose-500/20 border-rose-500/40 text-rose-200'
                              : a.severity === 'High Spike'
                              ? 'bg-amber-500/20 border-amber-500/40 text-amber-200'
                              : 'bg-cyan-500/15 border-cyan-500/35 text-cyan-200'
                          }`}
                        >
                          {a.severity}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-4 flex items-center justify-between text-xs text-slate-400">
              <span>
                Page {page} of {totalPages}
              </span>
              <div className="flex gap-2">
                <button
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="rounded-lg border border-slate-700 px-3 py-1 hover:bg-slate-800 disabled:opacity-40"
                >
                  Prev
                </button>
                <button
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="rounded-lg border border-slate-700 px-3 py-1 hover:bg-slate-800 disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          </Card>
        </>
      )}
    </div>
  );
};
