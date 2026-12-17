import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Database,
  FilterX,
  Gauge,
  MapPin,
  Wind,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../api/client';
import { useToast } from '../components/Toast';
import {
  Card,
  DemoNoticeBanner,
  EmptyDatasetState,
  LoadingSkeleton,
  PageHeader,
  StatCard,
} from '../components/UI';
import { DashboardOverviewResponse } from '../types';

interface Props {
  stations: string[];
  onLoadDemo: () => void;
  loadingDemo: boolean;
  refreshKey: number;
}

const POLLUTANTS = ['AQI', 'PM2.5', 'PM10', 'NO2', 'SO2', 'O3'];

export const OverviewDashboard: React.FC<Props> = ({
  stations,
  onLoadDemo,
  loadingDemo,
  refreshKey,
}) => {
  const { notify } = useToast();
  const [station, setStation] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [pollutant, setPollutant] = useState('AQI');
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<DashboardOverviewResponse | null>(null);

  const fetchOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.dashboardOverview({
        station: station || undefined,
        start_date: startDate || undefined,
        end_date: endDate || undefined,
        pollutant,
      });
      setData(res);
    } catch (err: any) {
      notify(err.message || 'Failed to load dashboard overview', 'error');
    } finally {
      setLoading(false);
    }
  }, [station, startDate, endDate, pollutant, notify]);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview, refreshKey]);

  const resetFilters = () => {
    setStation('');
    setStartDate('');
    setEndDate('');
    setPollutant('AQI');
  };

  if (loading && !data) return <LoadingSkeleton rows={2} />;

  if (!data?.has_dataset) {
    return (
      <>
        <PageHeader
          title="Overview Dashboard"
          subtitle="City-wide environmental intelligence across Bengaluru monitoring stations"
        />
        <EmptyDatasetState onLoadDemo={onLoadDemo} loadingDemo={loadingDemo} />
      </>
    );
  }

  const kpis = data.kpis;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Overview Dashboard"
        subtitle="Multi-station air quality KPIs, trends, and detected anomalies computed from active dataset"
        badge={data.source_layer ? `Layer: ${data.source_layer}` : undefined}
        actions={
          <button
            onClick={resetFilters}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-300 hover:text-white hover:border-slate-600 transition"
          >
            <FilterX className="h-3.5 w-3.5" />
            Reset Filters
          </button>
        }
      />

      <DemoNoticeBanner isDemo={data.is_demo} />

      {/* Filter Bar */}
      <Card className="!p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] uppercase tracking-wider text-slate-400 mb-1">
              Monitoring Station
            </label>
            <select
              value={station}
              onChange={(e) => setStation(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-900/90 px-3 py-2 text-sm text-slate-100 focus:border-cyan-500 focus:outline-none"
            >
              <option value="">All Bengaluru Stations</option>
              {stations.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] uppercase tracking-wider text-slate-400 mb-1">
              Primary Trend Metric
            </label>
            <select
              value={pollutant}
              onChange={(e) => setPollutant(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-900/90 px-3 py-2 text-sm text-slate-100 focus:border-cyan-500 focus:outline-none"
            >
              {POLLUTANTS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] uppercase tracking-wider text-slate-400 mb-1">
              Start Date
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-900/90 px-3 py-2 text-sm text-slate-100 focus:border-cyan-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] uppercase tracking-wider text-slate-400 mb-1">
              End Date
            </label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-900/90 px-3 py-2 text-sm text-slate-100 focus:border-cyan-500 focus:outline-none"
            />
          </div>
        </div>
      </Card>

      {data.empty || !kpis ? (
        <Card>
          <p className="text-sm text-slate-300 text-center py-8">{data.message}</p>
        </Card>
      ) : (
        <>
          {/* 8 KPI Statistic Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <StatCard
              label="Monitoring Stations"
              value={kpis.total_stations}
              hint="Active Bengaluru stations"
              icon={<MapPin className="h-4 w-4 text-cyan-400" />}
              accent="cyan"
            />
            <StatCard
              label="Total Observations"
              value={kpis.total_observations.toLocaleString()}
              hint="Filtered hourly/station records"
              icon={<Database className="h-4 w-4 text-teal-400" />}
              accent="teal"
            />
            <StatCard
              label="Average PM2.5"
              value={kpis.avg_pm25 !== null ? `${kpis.avg_pm25} µg/m³` : 'N/A'}
              hint="Fine particulate matter mean"
              icon={<Wind className="h-4 w-4 text-emerald-400" />}
              accent="emerald"
            />
            <StatCard
              label="Average PM10"
              value={kpis.avg_pm10 !== null ? `${kpis.avg_pm10} µg/m³` : 'N/A'}
              hint="Coarse particulate matter mean"
              icon={<Activity className="h-4 w-4 text-indigo-400" />}
              accent="indigo"
            />
            <StatCard
              label="Average AQI"
              value={kpis.avg_aqi ?? 'N/A'}
              hint="Mean Air Quality Index"
              icon={<Gauge className="h-4 w-4 text-cyan-400" />}
              accent="cyan"
            />
            <StatCard
              label="Highest Recorded AQI"
              value={kpis.highest_aqi ?? 'N/A'}
              hint="Peak observed index in slice"
              icon={<AlertTriangle className="h-4 w-4 text-rose-400" />}
              accent="rose"
            />
            <StatCard
              label="Dataset Date Range"
              value={`${kpis.date_start.slice(0, 10)}`}
              hint={`to ${kpis.date_end.slice(0, 10)}`}
              icon={<Calendar className="h-4 w-4 text-amber-400" />}
              accent="amber"
            />
            <StatCard
              label="Data Completeness"
              value={`${kpis.completeness_pct}%`}
              hint="Non-null pollutant coverage"
              icon={<CheckCircle2 className="h-4 w-4 text-emerald-400" />}
              accent="emerald"
            />
          </div>

          {/* Primary Trend Charts */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <Card
              title="1. Overall AQI Daily Trend"
              subtitle="Daily mean Air Quality Index across selected filters"
            >
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.trends || []}>
                    <defs>
                      <linearGradient id="aqiGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.45} />
                        <stop offset="95%" stopColor="#06b6d4" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="date" stroke="#64748b" fontSize={11} minTickGap={24} />
                    <YAxis stroke="#64748b" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        borderColor: '#1e293b',
                        borderRadius: 12,
                        fontSize: 12,
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="aqi"
                      name="Mean AQI"
                      stroke="#06b6d4"
                      strokeWidth={2}
                      fill="url(#aqiGrad)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card
              title={`2. ${pollutant === 'AQI' ? 'PM2.5' : pollutant} & PM10 Trend`}
              subtitle="Daily mean particulate concentration dynamics"
            >
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.trends || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="date" stroke="#64748b" fontSize={11} minTickGap={24} />
                    <YAxis stroke="#64748b" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        borderColor: '#1e293b',
                        borderRadius: 12,
                        fontSize: 12,
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Line
                      type="monotone"
                      dataKey={pollutant === 'AQI' ? 'pm25' : 'selected'}
                      name={pollutant === 'AQI' ? 'PM2.5 (µg/m³)' : pollutant}
                      stroke="#10b981"
                      strokeWidth={2}
                      dot={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="pm10"
                      name="PM10 (µg/m³)"
                      stroke="#14b8a6"
                      strokeWidth={1.7}
                      strokeDasharray="4 3"
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          {/* Station Comparison & Pollutant Distribution */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <Card
              title="3. Station-Wise Pollution Comparison"
              subtitle="Average AQI and PM2.5 ranked by Bengaluru station"
            >
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.station_comparison || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="Station" stroke="#64748b" fontSize={11} />
                    <YAxis stroke="#64748b" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        borderColor: '#1e293b',
                        borderRadius: 12,
                        fontSize: 12,
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="avg_aqi" name="Avg AQI" fill="#06b6d4" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="avg_pm25" name="Avg PM2.5" fill="#10b981" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card
              title="4. Pollutant Distribution Overview"
              subtitle="Mean and peak concentrations across measured pollutants (µg/m³)"
            >
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.pollutant_distribution || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="pollutant" stroke="#64748b" fontSize={11} />
                    <YAxis stroke="#64748b" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        borderColor: '#1e293b',
                        borderRadius: 12,
                        fontSize: 12,
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="average" name="Mean" fill="#14b8a6" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="max" name="Peak" fill="#6366f1" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          {/* Recent Anomalies & Dataset Overview */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <Card
              className="xl:col-span-2"
              title="5. Recent Detected Anomalies (IQR Baseline)"
              subtitle={`Target: ${data.recent_anomalies?.target} | Threshold > ${data.recent_anomalies?.threshold_upper ?? 'N/A'} | Total Flagged: ${data.recent_anomalies?.total_anomalies ?? 0} (${data.recent_anomalies?.anomaly_pct ?? 0}%)`}
            >
              {data.recent_anomalies?.items?.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-800 text-slate-400">
                      <tr>
                        <th className="py-2 pr-3">Timestamp</th>
                        <th className="py-2 pr-3">Station</th>
                        <th className="py-2 pr-3">Parameter</th>
                        <th className="py-2 pr-3">Value</th>
                        <th className="py-2">Severity</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {data.recent_anomalies.items.map((a, idx) => (
                        <tr key={idx} className="hover:bg-slate-800/30">
                          <td className="py-2 pr-3 font-mono text-slate-300">{a.timestamp}</td>
                          <td className="py-2 pr-3 text-slate-200 font-medium">{a.station}</td>
                          <td className="py-2 pr-3 text-slate-400">{a.pollutant}</td>
                          <td className="py-2 pr-3 font-semibold text-rose-300">{a.value}</td>
                          <td className="py-2">
                            <span className="rounded-full bg-rose-500/15 border border-rose-500/30 px-2 py-0.5 text-[11px] text-rose-300">
                              {a.severity}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-sm text-slate-400 py-6 text-center">
                  No statistical spikes detected above the IQR threshold in this slice.
                </p>
              )}
            </Card>

            <Card title="6. Dataset Overview" subtitle="Active storage & ingestion state">
              <dl className="space-y-3 text-xs">
                <div className="flex justify-between border-b border-slate-800/70 pb-2">
                  <dt className="text-slate-400">Dataset Name</dt>
                  <dd className="text-slate-100 font-medium text-right max-w-[180px] truncate">
                    {data.dataset_name}
                  </dd>
                </div>
                <div className="flex justify-between border-b border-slate-800/70 pb-2">
                  <dt className="text-slate-400">Origin</dt>
                  <dd className={data.is_demo ? 'text-amber-300 font-semibold' : 'text-emerald-300 font-semibold'}>
                    {data.is_demo ? 'DEMO DATA (Synthetic)' : 'User Uploaded CSV'}
                  </dd>
                </div>
                <div className="flex justify-between border-b border-slate-800/70 pb-2">
                  <dt className="text-slate-400">Pipeline Status</dt>
                  <dd className="text-cyan-300 font-medium uppercase">{data.status}</dd>
                </div>
                <div className="flex justify-between border-b border-slate-800/70 pb-2">
                  <dt className="text-slate-400">Raw Rows</dt>
                  <dd className="text-slate-200">{data.dataset_summary?.original_rows?.toLocaleString()}</dd>
                </div>
                <div className="flex justify-between border-b border-slate-800/70 pb-2">
                  <dt className="text-slate-400">Cleaned Rows</dt>
                  <dd className="text-slate-200">{data.dataset_summary?.cleaned_rows?.toLocaleString()}</dd>
                </div>
                <div className="flex justify-between border-b border-slate-800/70 pb-2">
                  <dt className="text-slate-400">Raw Duplicates Found</dt>
                  <dd className="text-slate-200">{data.dataset_summary?.duplicate_rows_raw ?? 0}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-400">Raw Missing Cells</dt>
                  <dd className="text-slate-200">{data.dataset_summary?.missing_raw ?? 0}</dd>
                </div>
              </dl>
            </Card>
          </div>
        </>
      )}
    </div>
  );
};
