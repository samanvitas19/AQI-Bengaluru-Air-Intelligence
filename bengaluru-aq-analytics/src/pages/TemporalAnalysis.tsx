import React, { useCallback, useEffect, useState } from 'react';
import { FilterX, Sparkles } from 'lucide-react';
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
} from '../components/UI';

interface Props {
  stations: string[];
  onLoadDemo: () => void;
  loadingDemo: boolean;
  refreshKey: number;
}

const METRICS = ['AQI', 'PM2.5', 'PM10', 'NO2', 'SO2', 'O3'];

export const TemporalAnalysis: React.FC<Props> = ({
  stations,
  onLoadDemo,
  loadingDemo,
  refreshKey,
}) => {
  const { notify } = useToast();
  const [metric, setMetric] = useState('AQI');
  const [station, setStation] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.temporalAnalytics({
        metric,
        station: station || undefined,
        start_date: startDate || undefined,
        end_date: endDate || undefined,
      });
      setData(res);
    } catch (err: any) {
      if (!err.message?.includes('No dataset')) {
        notify(err.message || 'Failed to compute temporal analysis', 'error');
      }
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [metric, station, startDate, endDate, notify]);

  useEffect(() => {
    fetchData();
  }, [fetchData, refreshKey]);

  if (loading && !data) return <LoadingSkeleton rows={2} />;
  if (!data) {
    return (
      <>
        <PageHeader
          title="Temporal Analysis (RQ2)"
          subtitle="Hourly, daily, weekly, monthly, seasonal, and weekday/weekend pollution patterns"
        />
        <EmptyDatasetState onLoadDemo={onLoadDemo} loadingDemo={loadingDemo} />
      </>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Temporal Analysis (RQ2)"
        subtitle="How air quality varies by hour, day, week, month, and meteorological season"
        badge={`Metric: ${metric}`}
        actions={
          <button
            onClick={() => {
              setMetric('AQI');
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
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] uppercase text-slate-400 mb-1">Parameter</label>
            <select
              value={metric}
              onChange={(e) => setMetric(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100"
            >
              {METRICS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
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
          {/* Data-Supported Analytical Observations */}
          {data.observations?.length > 0 && (
            <Card
              title="Automated Temporal Findings"
              subtitle="Observations derived directly from computed temporal aggregations"
              right={<Sparkles className="h-4 w-4 text-cyan-400" />}
            >
              <ul className="space-y-2 text-sm text-slate-200">
                {data.observations.map((obs: string, i: number) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-cyan-400 shrink-0" />
                    <span>{obs}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {/* Hour-of-Day & Hourly Variation */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <Card
              title={`Hour-of-Day Pattern (00:00–23:00) — ${metric}`}
              subtitle="Diurnal cycle averaging across all selected days"
            >
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.hour_of_day}>
                    <defs>
                      <linearGradient id="hodGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#14b8a6" stopOpacity={0.45} />
                        <stop offset="95%" stopColor="#14b8a6" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="hour_label" stroke="#64748b" fontSize={11} />
                    <YAxis stroke="#64748b" fontSize={11} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#0f172a', borderColor: '#1e293b', borderRadius: 12, fontSize: 12 }}
                    />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Area type="monotone" dataKey="value" name={`Mean ${metric}`} stroke="#14b8a6" fill="url(#hodGrad)" strokeWidth={2} />
                    <Line type="monotone" dataKey="median_val" name={`Median ${metric}`} stroke="#06b6d4" dot={false} strokeDasharray="4 3" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card
              title={`Recent Hourly Variation (Last 168 Hours) — ${metric}`}
              subtitle="Fine-grained hourly progression"
            >
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.hourly_variation}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="hour_bucket" stroke="#64748b" fontSize={10} minTickGap={26} />
                    <YAxis stroke="#64748b" fontSize={11} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#0f172a', borderColor: '#1e293b', borderRadius: 12, fontSize: 12 }}
                    />
                    <Line type="monotone" dataKey="value" name={metric} stroke="#06b6d4" strokeWidth={1.8} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          {/* Daily & Weekly Trends */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <Card title={`Daily Trend — ${metric}`} subtitle="Daily mean, min, and max envelope">
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.daily_trend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="date" stroke="#64748b" fontSize={11} minTickGap={24} />
                    <YAxis stroke="#64748b" fontSize={11} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#0f172a', borderColor: '#1e293b', borderRadius: 12, fontSize: 12 }}
                    />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Line type="monotone" dataKey="value" name="Daily Mean" stroke="#10b981" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="max_val" name="Daily Peak" stroke="#f59e0b" strokeWidth={1.2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card title={`Weekly & Monthly Progression — ${metric}`} subtitle="Aggregated by ISO week">
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.weekly_trend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="week" stroke="#64748b" fontSize={11} />
                    <YAxis stroke="#64748b" fontSize={11} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#0f172a', borderColor: '#1e293b', borderRadius: 12, fontSize: 12 }}
                    />
                    <Bar dataKey="value" name={`Weekly Avg ${metric}`} fill="#06b6d4" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          {/* Monthly, Seasonal & Weekday vs Weekend */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Card title={`Monthly Averages — ${metric}`} subtitle="Month-by-month breakdown">
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.monthly_trend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="month" stroke="#64748b" fontSize={11} />
                    <YAxis stroke="#64748b" fontSize={11} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#0f172a', borderColor: '#1e293b', borderRadius: 12, fontSize: 12 }}
                    />
                    <Bar dataKey="value" name={`Monthly Mean`} fill="#14b8a6" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card title={`Seasonal Comparison — ${metric}`} subtitle="Observed meteorological seasons">
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.seasonal_trend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="season" stroke="#64748b" fontSize={10} />
                    <YAxis stroke="#64748b" fontSize={11} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#0f172a', borderColor: '#1e293b', borderRadius: 12, fontSize: 12 }}
                    />
                    <Bar dataKey="value" name="Seasonal Mean" fill="#10b981" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card title={`Weekday vs Weekend — ${metric}`} subtitle="Day-of-week & commuter effect">
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.day_of_week_trend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="day_name" stroke="#64748b" fontSize={10} tickFormatter={(v) => String(v).slice(0, 3)} />
                    <YAxis stroke="#64748b" fontSize={11} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#0f172a', borderColor: '#1e293b', borderRadius: 12, fontSize: 12 }}
                    />
                    <Bar dataKey="value" name={`Mean ${metric}`} fill="#6366f1" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  );
};
