import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  ShieldAlert,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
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
  onLoadDemo: () => void;
  loadingDemo: boolean;
  refreshKey: number;
}

export const InsightsReports: React.FC<Props> = ({
  onLoadDemo,
  loadingDemo,
  refreshKey,
}) => {
  const { notify } = useToast();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  const [reportsList, setReportsList] = useState<any[]>([]);
  const [generatingFmt, setGeneratingFmt] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [ins, reps] = await Promise.all([api.insights(), api.listReports()]);
      setData(ins);
      setReportsList(reps?.reports || []);
    } catch (err: any) {
      if (!err.message?.includes('No dataset')) {
        notify(err.message || 'Failed to compute insights', 'error');
      }
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadAll();
  }, [loadAll, refreshKey]);

  const handleGenerate = async (fmt: 'pdf' | 'csv' | 'xlsx') => {
    setGeneratingFmt(fmt);
    try {
      const res = await api.generateReport({ format: fmt });
      notify(`Generated ${fmt.toUpperCase()} report: ${res.filename}`, 'success');
      const reps = await api.listReports();
      setReportsList(reps?.reports || []);
      // Trigger direct download
      window.open(`${api.baseUrl}/reports/download/${res.report_id}`, '_blank');
    } catch (err: any) {
      notify(err.message || `Failed to generate ${fmt.toUpperCase()} report`, 'error');
    } finally {
      setGeneratingFmt(null);
    }
  };

  if (loading && !data) return <LoadingSkeleton rows={2} />;
  if (!data) {
    return (
      <>
        <PageHeader
          title="Insights & Reports"
          subtitle="Automated findings across RQ1–RQ5 and downloadable PDF/CSV/Excel academic reports"
        />
        <EmptyDatasetState onLoadDemo={onLoadDemo} loadingDemo={loadingDemo} />
      </>
    );
  }

  const h = data.highlights || {};

  return (
    <div className="space-y-6">
      <PageHeader
        title="Automated Insights & Reports"
        subtitle="Synthesized research findings and exportable 10-section PDF, CSV, and Excel reports"
        actions={
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => handleGenerate('pdf')}
              disabled={generatingFmt !== null}
              className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 transition disabled:opacity-60"
            >
              {generatingFmt === 'pdf' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileText className="h-3.5 w-3.5" />
              )}
              Download PDF Report
            </button>
            <button
              onClick={() => handleGenerate('csv')}
              disabled={generatingFmt !== null}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 transition disabled:opacity-60"
            >
              {generatingFmt === 'csv' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              Download CSV
            </button>
            <button
              onClick={() => handleGenerate('xlsx')}
              disabled={generatingFmt !== null}
              className="inline-flex items-center gap-1.5 rounded-xl border border-teal-500/40 bg-teal-500/15 px-3.5 py-2 text-xs font-semibold text-teal-300 hover:bg-teal-500/25 transition disabled:opacity-60"
            >
              {generatingFmt === 'xlsx' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileSpreadsheet className="h-3.5 w-3.5" />
              )}
              Download Excel (.xlsx)
            </button>
          </div>
        }
      />

      <DemoNoticeBanner isDemo={data.is_demo} />

      {/* Highlights */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Most Polluted Station"
          value={h.most_polluted_station?.Station || 'N/A'}
          hint={h.most_polluted_station ? `Mean AQI: ${h.most_polluted_station.avg_aqi}` : undefined}
          icon={<ShieldAlert className="h-4 w-4 text-rose-400" />}
          accent="rose"
        />
        <StatCard
          label="Least Polluted Station"
          value={h.least_polluted_station?.Station || 'N/A'}
          hint={h.least_polluted_station ? `Mean AQI: ${h.least_polluted_station.avg_aqi}` : undefined}
          icon={<Award className="h-4 w-4 text-emerald-400" />}
          accent="emerald"
        />
        <StatCard
          label="Strongest AQI Driver"
          value={h.strongest_aqi_correlation?.pollutant || 'N/A'}
          hint={
            h.strongest_aqi_correlation
              ? `Pearson r = ${h.strongest_aqi_correlation.correlation}`
              : undefined
          }
          icon={<Sparkles className="h-4 w-4 text-cyan-400" />}
          accent="cyan"
        />
        <StatCard
          label="Most Common Anomaly Station"
          value={h.most_common_anomaly_station?.Station || 'N/A'}
          hint={
            h.most_common_anomaly_station
              ? `${h.most_common_anomaly_station.anomalies} spikes (${h.most_common_anomaly_station.anomaly_pct}%)`
              : undefined
          }
          icon={<TrendingUp className="h-4 w-4 text-amber-400" />}
          accent="amber"
        />
      </div>

      {/* Research Questions Answers */}
      <Card
        title="Research Question Synthesis (RQ1 – RQ5)"
        subtitle="Direct data-calculated answers derived from the currently loaded dataset"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {(data.research_questions || []).map((rq: any) => (
            <div
              key={rq.rq}
              className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-1.5"
            >
              <div className="flex items-center gap-2">
                <span className="rounded-md bg-cyan-500/20 border border-cyan-500/40 px-2 py-0.5 text-xs font-bold text-cyan-300">
                  {rq.rq}
                </span>
                <span className="text-xs font-semibold text-white">{rq.question}</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed pt-1">{rq.finding}</p>
            </div>
          ))}
        </div>
      </Card>

      {/* PDF Report Structure & Generated Reports History */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <Card
          title="10-Section Academic PDF Report Contents"
          subtitle="Automatically populated from live dataset metrics"
        >
          <ol className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-300">
            {[
              '1. Project Title & Department Header',
              '2. Dataset Description & Coverage',
              '3. Dataset Descriptive Statistics',
              '4. Data Preprocessing & Cleaning Audit',
              '5. Temporal Analysis (RQ2)',
              '6. Spatial / Station Rankings (RQ1)',
              '7. Pollutant Correlation Analysis (RQ3)',
              '8. Statistical Anomaly Detection (RQ4)',
              '9. Forecasting Evaluation Metrics (RQ5)',
              '10. Conclusions & RQ Synthesis',
            ].map((item) => (
              <li
                key={item}
                className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2"
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                <span>{item}</span>
              </li>
            ))}
          </ol>
        </Card>

        <Card title="Generated Reports Archive" subtitle="Stored reports ready for download">
          {reportsList.length ? (
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {reportsList.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/60 px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-slate-100 truncate">{r.filename}</div>
                    <div className="text-[11px] text-slate-400">
                      Format: {r.format.toUpperCase()} • {r.created_at.slice(0, 19).replace('T', ' ')}
                    </div>
                  </div>
                  <a
                    href={`${api.baseUrl}/reports/download/${r.id}`}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1.5 text-cyan-300 hover:bg-slate-700 shrink-0"
                  >
                    <Download className="h-3.5 w-3.5" /> Download
                  </a>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400 py-8 text-center">
              No reports generated yet. Click one of the export buttons above to build your report.
            </p>
          )}
        </Card>
      </div>
    </div>
  );
};
