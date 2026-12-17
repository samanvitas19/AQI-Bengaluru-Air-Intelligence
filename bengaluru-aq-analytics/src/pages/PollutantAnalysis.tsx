import React, { useCallback, useEffect, useState } from 'react';
import { FilterX, Sparkles } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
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
} from '../components/UI';

interface Props {
  stations: string[];
  onLoadDemo: () => void;
  loadingDemo: boolean;
  refreshKey: number;
}

const PARAMS = ['PM2.5', 'PM10', 'NO2', 'SO2', 'O3', 'AQI'];
const SCATTER_POLLUTANTS = ['PM2.5', 'PM10', 'NO2', 'SO2', 'O3'];

export const PollutantAnalysis: React.FC<Props> = ({
  stations,
  onLoadDemo,
  loadingDemo,
  refreshKey,
}) => {
  const { notify } = useToast();
  const [station, setStation] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [distParam, setDistParam] = useState('PM2.5');
  const [scatterParam, setScatterParam] = useState('PM2.5');
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.pollutantAnalytics({
        station: station || undefined,
        start_date: startDate || undefined,
        end_date: endDate || undefined,
      });
      setData(res);
    } catch (err: any) {
      if (!err.message?.includes('No dataset')) {
        notify(err.message || 'Failed to compute pollutant analysis', 'error');
      }
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [station, startDate, endDate, notify]);

  useEffect(() => {
    fetchData();
  }, [fetchData, refreshKey]);

  if (loading && !data) return <LoadingSkeleton rows={2} />;
  if (!data) {
    return (
      <>
        <PageHeader
          title="Pollutant & Correlation Analysis (RQ3)"
          subtitle="Pollutant distributions, Pearson correlation matrix, and relationships with AQI"
        />
        <EmptyDatasetState onLoadDemo={onLoadDemo} loadingDemo={loadingDemo} />
      </>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pollutant & Correlation Analysis (RQ3)"
        subtitle="Explore pollutant distributions and quantify linear correlations with AQI"
        actions={
          <button
            onClick={() => {
              setStation('');
              setStartDate('');
              setEndDate('');
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-300 hover:text-white"
          >
            <FilterX className="h-3.5 w-3.5" /> Reset Filters
          </button>
        }
      />

      <DemoNoticeBanner isDemo={data.is_demo} />

      <Card className="!p-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] uppercase text-slate-400 mb-1">Station</label>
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
          <div>
            <label className="block text-[11px] uppercase text-slate-400 mb-1">Start Date</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100"
            />
          </div>
          <div>
            <label className="block text-[11px] uppercase text-slate-400 mb-1">End Date</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100"
            />
          </div>
        </div>
      </Card>

      {data.empty ? (
        <Card>
          <p className="text-center text-sm text-slate-300 py-8">{data.message}</p>
        </Card>
      ) : (
        <>
          {data.insights?.length > 0 && (
            <Card
              title="Correlation Insights (Correlation vs Causation)"
              right={<Sparkles className="h-4 w-4 text-cyan-400" />}
            >
              <ul className="space-y-2 text-sm text-slate-200">
                {data.insights.map((ins: string, i: number) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-cyan-400 shrink-0" />
                    <span>{ins}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {/* Distribution Histogram & Scatter vs AQI */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <Card
              title={`${distParam} Distribution Histogram`}
              subtitle="Frequency distribution across 10 value buckets"
              right={
                <select
                  value={distParam}
                  onChange={(e) => setDistParam(e.target.value)}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-100"
                >
                  {PARAMS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              }
            >
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.distributions?.[distParam] || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="range" stroke="#64748b" fontSize={10} />
                    <YAxis stroke="#64748b" fontSize={11} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#0f172a', borderColor: '#1e293b', borderRadius: 12, fontSize: 12 }}
                    />
                    <Bar dataKey="count" name="Observations" fill="#14b8a6" radius={[5, 5, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card
              title={`Scatter Plot: ${scatterParam} vs AQI`}
              subtitle="Sampled relationship between selected pollutant and AQI"
              right={
                <select
                  value={scatterParam}
                  onChange={(e) => setScatterParam(e.target.value)}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-100"
                >
                  {SCATTER_POLLUTANTS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              }
            >
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis type="number" dataKey="x" name={scatterParam} stroke="#64748b" fontSize={11} />
                    <YAxis type="number" dataKey="y" name="AQI" stroke="#64748b" fontSize={11} />
                    <Tooltip
                      cursor={{ strokeDasharray: '3 3' }}
                      contentStyle={{ backgroundColor: '#0f172a', borderColor: '#1e293b', borderRadius: 12, fontSize: 12 }}
                    />
                    <Scatter
                      name={`${scatterParam} vs AQI`}
                      data={data.scatter_data?.[scatterParam] || []}
                      fill="#06b6d4"
                      fillOpacity={0.7}
                    />
                  </ScatterChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          {/* Correlation Heatmap & AQI Drivers */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            <Card
              className="xl:col-span-7"
              title="Pollutant Correlation Matrix (Pearson r)"
              subtitle="Pairwise linear correlation coefficients (-1.0 to +1.0)"
            >
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-separate border-spacing-1">
                  <thead>
                    <tr className="text-slate-400">
                      <th className="text-left py-1.5 px-2">Parameter</th>
                      {PARAMS.map((p) => (
                        <th key={p} className="text-center py-1.5 px-2">
                          {p}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {(data.correlation_matrix || []).map((row: any) => (
                      <tr key={row.parameter}>
                        <td className="py-2 px-2 font-semibold text-slate-200">{row.parameter}</td>
                        {PARAMS.map((col) => {
                          const v = row[col];
                          const absV = v !== null && v !== undefined ? Math.abs(v) : 0;
                          const bg =
                            v === null || v === undefined
                              ? 'rgba(30,41,59,0.5)'
                              : v >= 0
                              ? `rgba(16, 185, 129, ${(0.12 + absV * 0.65).toFixed(2)})`
                              : `rgba(244, 63, 94, ${(0.12 + absV * 0.65).toFixed(2)})`;
                          return (
                            <td
                              key={col}
                              className="py-2.5 px-2 text-center rounded-lg font-mono font-semibold text-white"
                              style={{ backgroundColor: bg }}
                            >
                              {v !== null && v !== undefined ? v.toFixed(2) : '—'}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>

            <Card
              className="xl:col-span-5"
              title="Pollutant Correlations with AQI"
              subtitle="Ranked by absolute Pearson correlation"
            >
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.aqi_correlations || []} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis type="number" domain={[-1, 1]} stroke="#64748b" fontSize={11} />
                    <YAxis dataKey="pollutant" type="category" width={60} stroke="#64748b" fontSize={11} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#0f172a', borderColor: '#1e293b', borderRadius: 12, fontSize: 12 }}
                    />
                    <Bar dataKey="correlation" name="Pearson r" fill="#10b981" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          {/* Summary Statistics Table */}
          <Card title="Pollutant Descriptive Statistics" subtitle="Computed percentiles and dispersion">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 text-slate-400">
                  <tr>
                    <th className="py-2 pr-3">Parameter</th>
                    <th className="py-2 pr-3">Count</th>
                    <th className="py-2 pr-3">Mean</th>
                    <th className="py-2 pr-3">Median</th>
                    <th className="py-2 pr-3">Std Dev</th>
                    <th className="py-2 pr-3">Min</th>
                    <th className="py-2 pr-3">P25</th>
                    <th className="py-2 pr-3">P75</th>
                    <th className="py-2 pr-3">P95</th>
                    <th className="py-2">Max</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {(data.summary_stats || []).map((s: any) => (
                    <tr key={s.pollutant} className="hover:bg-slate-800/30">
                      <td className="py-2 pr-3 font-semibold text-cyan-300">{s.pollutant}</td>
                      <td className="py-2 pr-3 text-slate-300">{s.count.toLocaleString()}</td>
                      <td className="py-2 pr-3 text-white font-medium">{s.mean ?? '—'}</td>
                      <td className="py-2 pr-3 text-slate-300">{s.median ?? '—'}</td>
                      <td className="py-2 pr-3 text-slate-400">{s.std ?? '—'}</td>
                      <td className="py-2 pr-3 text-slate-400">{s.min ?? '—'}</td>
                      <td className="py-2 pr-3 text-slate-300">{s.p25 ?? '—'}</td>
                      <td className="py-2 pr-3 text-slate-300">{s.p75 ?? '—'}</td>
                      <td className="py-2 pr-3 text-amber-300">{s.p95 ?? '—'}</td>
                      <td className="py-2 text-rose-300">{s.max ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
};
