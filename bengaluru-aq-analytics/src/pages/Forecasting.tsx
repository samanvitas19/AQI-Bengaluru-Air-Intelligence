import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Cpu,
  Gauge,
  Loader2,
  Play,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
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

interface Props {
  stations: string[];
  onLoadDemo: () => void;
  loadingDemo: boolean;
  refreshKey: number;
}

export const Forecasting: React.FC<Props> = ({
  stations,
  onLoadDemo,
  loadingDemo,
  refreshKey,
}) => {
  const { notify } = useToast();
  const [target, setTarget] = useState('PM2.5');
  const [station, setStation] = useState('');
  const [modelName, setModelName] = useState('moving_average');
  const [horizonHours, setHorizonHours] = useState(24);
  const [windowSize, setWindowSize] = useState(24);
  const [testRatio, setTestRatio] = useState(0.2);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [data, setData] = useState<any>(null);

  const executeForecast = useCallback(
    async (showToast = false) => {
      setRunning(true);
      try {
        const res = await api.runForecast({
          target,
          station: station || undefined,
          horizon_hours: horizonHours,
          model_name: modelName,
          window_size: windowSize,
          test_ratio: testRatio,
        });
        setData(res);
        if (showToast) {
          if (res.sufficient_data) {
            notify(
              `Forecast generated for ${res.target} (${res.horizon_hours}h) • Test RMSE: ${res.metrics.rmse}`,
              'success'
            );
          } else {
            notify(res.message || 'Insufficient data for forecasting', 'info');
          }
        }
      } catch (err: any) {
        if (!err.message?.includes('No dataset')) {
          notify(err.message || 'Forecast failed', 'error');
        }
        setData(null);
      } finally {
        setLoading(false);
        setRunning(false);
      }
    },
    [target, station, horizonHours, modelName, windowSize, testRatio, notify]
  );

  useEffect(() => {
    executeForecast(false);
  }, [executeForecast, refreshKey]);

  if (loading && !data) return <LoadingSkeleton rows={2} />;
  if (!data) {
    return (
      <>
        <PageHeader
          title="Forecasting (RQ5)"
          subtitle="Configurable baseline & machine learning forecasting for PM2.5 and AQI"
        />
        <EmptyDatasetState onLoadDemo={onLoadDemo} loadingDemo={loadingDemo} />
      </>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Air Quality Forecasting (RQ5)"
        subtitle="Chronological train/test evaluation with transparent baselines and autoregressive ML"
        badge={data.model_label || modelName}
        actions={
          <button
            onClick={() => executeForecast(true)}
            disabled={running}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 px-4 py-2.5 text-xs font-semibold text-slate-950 hover:opacity-90 transition disabled:opacity-60"
          >
            {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
            {running ? 'Running Forecast...' : 'Generate Forecast'}
          </button>
        }
      />

      <DemoNoticeBanner isDemo={data.is_demo} />

      {/* Controls */}
      <Card className="!p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-[11px] uppercase text-slate-400 mb-1">Target</label>
            <select
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100"
            >
              <option value="PM2.5">PM2.5</option>
              <option value="AQI">AQI</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] uppercase text-slate-400 mb-1">Station</label>
            <select
              value={station}
              onChange={(e) => setStation(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100"
            >
              <option value="">All Stations (City Mean)</option>
              {stations.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] uppercase text-slate-400 mb-1">Forecasting Model</label>
            <select
              value={modelName}
              onChange={(e) => setModelName(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100"
            >
              <option value="moving_average">Moving-Average Baseline</option>
              <option value="persistence">Persistence Baseline (y[t-1])</option>
              <option value="ridge_lag">Ridge Lag Regression (Scikit-learn)</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] uppercase text-slate-400 mb-1">Horizon (Hours)</label>
            <select
              value={horizonHours}
              onChange={(e) => setHorizonHours(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100"
            >
              <option value={12}>12 Hours</option>
              <option value={24}>24 Hours</option>
              <option value={48}>48 Hours</option>
              <option value={72}>72 Hours (3 Days)</option>
              <option value={168}>168 Hours (7 Days)</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] uppercase text-slate-400 mb-1">
              {modelName === 'moving_average' ? 'MA Window (steps)' : 'Test Split (%)'}
            </label>
            {modelName === 'moving_average' ? (
              <input
                type="number"
                min={3}
                max={168}
                value={windowSize}
                onChange={(e) => setWindowSize(Number(e.target.value) || 24)}
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100"
              />
            ) : (
              <select
                value={testRatio}
                onChange={(e) => setTestRatio(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100"
              >
                <option value={0.15}>15% Held-Out</option>
                <option value={0.2}>20% Held-Out</option>
                <option value={0.25}>25% Held-Out</option>
                <option value={0.3}>30% Held-Out</option>
              </select>
            )}
          </div>
        </div>
      </Card>

      {!data.sufficient_data ? (
        <Card>
          <div className="flex items-start gap-3 py-4 text-amber-200">
            <AlertCircle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <h3 className="font-semibold text-sm">Insufficient Data for Reliable Forecasting</h3>
              <p className="text-xs text-slate-300 mt-1">{data.message}</p>
            </div>
          </div>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              label="Test MAE"
              value={data.metrics?.mae ?? 'N/A'}
              hint="Mean Absolute Error (held-out)"
              icon={<Gauge className="h-4 w-4 text-cyan-400" />}
              accent="cyan"
            />
            <StatCard
              label="Test RMSE"
              value={data.metrics?.rmse ?? 'N/A'}
              hint="Root Mean Squared Error"
              icon={<Activity className="h-4 w-4 text-emerald-400" />}
              accent="emerald"
            />
            <StatCard
              label="Test R² Score"
              value={data.metrics?.r2 ?? 'N/A'}
              hint={`MAPE: ${data.metrics?.mape_pct ?? 'N/A'}%`}
              icon={<TrendingUp className="h-4 w-4 text-teal-400" />}
              accent="teal"
            />
            <StatCard
              label="Train / Test Split"
              value={`${data.train_count} / ${data.test_count}`}
              hint={`Frequency: ${data.frequency} • ${data.horizon_steps} forecast steps`}
              icon={<Cpu className="h-4 w-4 text-indigo-400" />}
              accent="indigo"
            />
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/70 px-4 py-2.5 text-xs text-slate-300">
            <strong>Evaluation Methodology:</strong> {data.methodology_note}
          </div>

          <Card
            title={`${data.target} Historical, Held-Out Test & ${data.horizon_hours}h Forecast`}
            subtitle={`Station: ${data.station} • Model: ${data.model_label}`}
          >
            <div className="h-84">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={data.chart_series}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="timestamp" stroke="#64748b" fontSize={10} minTickGap={30} />
                  <YAxis stroke="#64748b" fontSize={11} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#0f172a', borderColor: '#1e293b', borderRadius: 12, fontSize: 12 }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Area
                    type="monotone"
                    dataKey="upper_bound"
                    name="Forecast Upper Band"
                    stroke="none"
                    fill="#10b981"
                    fillOpacity={0.14}
                  />
                  <Line
                    type="monotone"
                    dataKey="actual"
                    name="Observed (History & Test Actual)"
                    stroke="#06b6d4"
                    strokeWidth={2}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="test_predicted"
                    name="Test Predicted (Out-of-Sample)"
                    stroke="#f59e0b"
                    strokeWidth={2}
                    strokeDasharray="4 3"
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="forecast"
                    name="Future Forecast"
                    stroke="#10b981"
                    strokeWidth={2.5}
                    dot={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <Card title="Future Forecast Schedule" subtitle={`Next ${data.horizon_steps} predicted ${data.frequency} steps`}>
              <div className="overflow-x-auto max-h-72">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-800 text-slate-400 sticky top-0 bg-[#0d1627]">
                    <tr>
                      <th className="py-2 pr-3">Step</th>
                      <th className="py-2 pr-3">Timestamp</th>
                      <th className="py-2 pr-3">Predicted {data.target}</th>
                      <th className="py-2">Uncertainty Band</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {(data.future_forecast || []).map((f: any) => (
                      <tr key={f.step} className="hover:bg-slate-800/30">
                        <td className="py-2 pr-3 text-slate-400">+{f.step}</td>
                        <td className="py-2 pr-3 font-mono text-slate-200">{f.timestamp}</td>
                        <td className="py-2 pr-3 font-bold text-emerald-300">{f.forecast}</td>
                        <td className="py-2 text-slate-400">
                          {f.lower_bound} – {f.upper_bound}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>

            <Card title="Held-Out Test Comparison" subtitle="Actual vs predicted values on unseen test window">
              <div className="overflow-x-auto max-h-72">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-800 text-slate-400 sticky top-0 bg-[#0d1627]">
                    <tr>
                      <th className="py-2 pr-3">Timestamp</th>
                      <th className="py-2 pr-3">Actual</th>
                      <th className="py-2 pr-3">Predicted</th>
                      <th className="py-2">Residual Error</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {(data.test_comparison || []).map((t: any, idx: number) => (
                      <tr key={idx} className="hover:bg-slate-800/30">
                        <td className="py-2 pr-3 font-mono text-slate-300">{t.timestamp}</td>
                        <td className="py-2 pr-3 text-cyan-300 font-medium">{t.actual}</td>
                        <td className="py-2 pr-3 text-amber-300 font-medium">{t.predicted}</td>
                        <td className="py-2 text-slate-300">{t.error}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  );
};
