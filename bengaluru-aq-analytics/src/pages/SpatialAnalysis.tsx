import React, { useCallback, useEffect, useState } from 'react';
import { Award, FilterX, Info, MapPin, ShieldAlert, Sparkles } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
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

export const SpatialAnalysis: React.FC<Props> = ({
  stations,
  onLoadDemo,
  loadingDemo,
  refreshKey,
}) => {
  const { notify } = useToast();
  const [station, setStation] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.spatialAnalytics({
        station: station || undefined,
        start_date: startDate || undefined,
        end_date: endDate || undefined,
      });
      setData(res);
    } catch (err: any) {
      if (!err.message?.includes('No dataset')) {
        notify(err.message || 'Failed to compute spatial analysis', 'error');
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
          title="Spatial / Station-Wise Analysis (RQ1)"
          subtitle="Cross-station air quality comparison, rankings, and pollutant heatmap"
        />
        <EmptyDatasetState onLoadDemo={onLoadDemo} loadingDemo={loadingDemo} />
      </>
    );
  }

  const hi = data.highest_station;
  const lo = data.lowest_station;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Spatial / Station-Wise Analysis (RQ1)"
        subtitle="Comparing pollution severity and pollutant profiles across Bengaluru monitoring stations"
        badge={`${data.stations_count || 0} Stations`}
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
            <label className="block text-[11px] uppercase text-slate-400 mb-1">
              Highlight Station
            </label>
            <select
              value={station}
              onChange={(e) => setStation(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100"
            >
              <option value="">All Stations Overview</option>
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
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              label="Highest Pollution Station"
              value={hi?.Station || 'N/A'}
              hint={hi ? `Mean AQI: ${hi.avg_aqi} (${hi.aqi_band})` : undefined}
              icon={<ShieldAlert className="h-4 w-4 text-rose-400" />}
              accent="rose"
            />
            <StatCard
              label="Lowest Pollution Station"
              value={lo?.Station || 'N/A'}
              hint={lo ? `Mean AQI: ${lo.avg_aqi} (${lo.aqi_band})` : undefined}
              icon={<Award className="h-4 w-4 text-emerald-400" />}
              accent="emerald"
            />
            <StatCard
              label="Highest Avg PM2.5"
              value={hi?.avg_pm25 ? `${hi.avg_pm25} µg/m³` : 'N/A'}
              hint={hi ? `Station: ${hi.Station}` : undefined}
              icon={<MapPin className="h-4 w-4 text-amber-400" />}
              accent="amber"
            />
            <StatCard
              label="Selected Station Focus"
              value={data.selected_station ? data.selected_station.Station : 'All Stations'}
              hint={
                data.selected_station
                  ? `Rank #${data.selected_station.rank} • Avg AQI ${data.selected_station.avg_aqi}`
                  : `${data.stations_count} stations compared`
              }
              icon={<MapPin className="h-4 w-4 text-cyan-400" />}
              accent="cyan"
            />
          </div>

          {data.observations?.length > 0 && (
            <Card
              title="Spatial Analysis Observations"
              right={<Sparkles className="h-4 w-4 text-cyan-400" />}
            >
              <ul className="space-y-2 text-sm text-slate-200">
                {data.observations.map((obs: string, i: number) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-teal-400 shrink-0" />
                    <span>{obs}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {/* Charts */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <Card
              title="Station-Wise AQI & PM2.5 Comparison"
              subtitle="Stations ranked from highest to lowest mean AQI"
            >
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.station_rankings}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="Station" stroke="#64748b" fontSize={11} />
                    <YAxis stroke="#64748b" fontSize={11} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#0f172a', borderColor: '#1e293b', borderRadius: 12, fontSize: 12 }}
                    />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="avg_aqi" name="Avg AQI" fill="#06b6d4" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="avg_pm25" name="Avg PM2.5" fill="#10b981" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card
              title="Multi-Pollutant Distribution by Station"
              subtitle="Mean PM10, NO2, SO2, and O3 concentrations (µg/m³)"
            >
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.station_rankings}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="Station" stroke="#64748b" fontSize={11} />
                    <YAxis stroke="#64748b" fontSize={11} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#0f172a', borderColor: '#1e293b', borderRadius: 12, fontSize: 12 }}
                    />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="avg_pm10" name="PM10" fill="#14b8a6" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="avg_no2" name="NO2" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="avg_o3" name="O3" fill="#6366f1" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="avg_so2" name="SO2" fill="#ec4899" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          {/* Heatmap: Stations vs Pollutants */}
          <Card
            title="Station × Pollutant Intensity Heatmap"
            subtitle="Relative normalized intensity across Bengaluru monitoring stations"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-separate border-spacing-1.5">
                <thead>
                  <tr className="text-slate-400">
                    <th className="text-left py-1.5 px-2">Station</th>
                    {['PM2.5', 'PM10', 'NO2', 'SO2', 'O3', 'AQI'].map((p) => (
                      <th key={p} className="text-center py-1.5 px-2">
                        {p}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(data.heatmap_matrix || []).map((row: any) => (
                    <tr
                      key={row.station}
                      className={station === row.station ? 'ring-1 ring-cyan-400 rounded-lg' : ''}
                    >
                      <td className="py-2 px-2 font-semibold text-slate-200 whitespace-nowrap">
                        {row.station}
                      </td>
                      {row.cells.map((cell: any) => {
                        const alpha = 0.14 + cell.intensity * 0.68;
                        return (
                          <td
                            key={cell.pollutant}
                            className="py-2.5 px-3 text-center rounded-lg font-semibold text-white"
                            style={{
                              backgroundColor: `rgba(6, 182, 212, ${alpha.toFixed(2)})`,
                            }}
                          >
                            {cell.value ?? '—'}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Optional Geo Plot only if real coordinates were present in uploaded CSV */}
          {data.has_coordinates ? (
            <Card
              title="Bengaluru Monitoring Station Coordinates"
              subtitle="Plotted directly from Latitude/Longitude columns in uploaded dataset"
            >
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis type="number" dataKey="longitude" name="Longitude" domain={['auto', 'auto']} stroke="#64748b" fontSize={11} />
                    <YAxis type="number" dataKey="latitude" name="Latitude" domain={['auto', 'auto']} stroke="#64748b" fontSize={11} />
                    <ZAxis type="number" dataKey="avg_aqi" range={[120, 600]} name="Avg AQI" />
                    <Tooltip
                      cursor={{ strokeDasharray: '3 3' }}
                      contentStyle={{ backgroundColor: '#0f172a', borderColor: '#1e293b', borderRadius: 12, fontSize: 12 }}
                    />
                    <Scatter name="Stations" data={data.coordinates} fill="#10b981" />
                  </ScatterChart>
                </ResponsiveContainer>
              </div>
            </Card>
          ) : (
            <div className="flex items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-900/70 px-4 py-3 text-xs text-slate-400">
              <Info className="h-4 w-4 text-cyan-400 shrink-0" />
              <span>{data.coordinate_notice}</span>
            </div>
          )}

          {/* Full Station Rankings Table */}
          <Card title="Station Ranking Summary Table" subtitle="Complete cross-station metrics">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 text-slate-400">
                  <tr>
                    <th className="py-2 pr-3">Rank</th>
                    <th className="py-2 pr-3">Station</th>
                    <th className="py-2 pr-3">Observations</th>
                    <th className="py-2 pr-3">Avg AQI</th>
                    <th className="py-2 pr-3">Max AQI</th>
                    <th className="py-2 pr-3">Avg PM2.5</th>
                    <th className="py-2 pr-3">Avg PM10</th>
                    <th className="py-2 pr-3">Avg NO2</th>
                    <th className="py-2 pr-3">AQI &gt; 100 (%)</th>
                    <th className="py-2">Band</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {data.station_rankings.map((r: any) => (
                    <tr key={r.Station} className="hover:bg-slate-800/30">
                      <td className="py-2.5 pr-3 font-bold text-cyan-400">#{r.rank}</td>
                      <td className="py-2.5 pr-3 font-semibold text-slate-100">{r.Station}</td>
                      <td className="py-2.5 pr-3 text-slate-300">{r.observations}</td>
                      <td className="py-2.5 pr-3 font-semibold text-white">{r.avg_aqi}</td>
                      <td className="py-2.5 pr-3 text-rose-300">{r.max_aqi}</td>
                      <td className="py-2.5 pr-3 text-emerald-300">{r.avg_pm25}</td>
                      <td className="py-2.5 pr-3 text-slate-300">{r.avg_pm10}</td>
                      <td className="py-2.5 pr-3 text-slate-300">{r.avg_no2}</td>
                      <td className="py-2.5 pr-3 text-amber-300">{r.elevated_pct}%</td>
                      <td className="py-2.5">
                        <span className="rounded-full border border-slate-700 bg-slate-800 px-2 py-0.5 text-[11px] text-slate-200">
                          {r.aqi_band}
                        </span>
                      </td>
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
