import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Code2,
  Cpu,
  Database,
  Loader2,
  Play,
  Server,
  Terminal,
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
import { ProcessingStatusResponse } from '../types';

interface Props {
  onLoadDemo: () => void;
  loadingDemo: boolean;
  onProcessed: () => void;
  refreshKey: number;
}

export const BigDataProcessing: React.FC<Props> = ({
  onLoadDemo,
  loadingDemo,
  onProcessed,
  refreshKey,
}) => {
  const { notify } = useToast();
  const [statusData, setStatusData] = useState<ProcessingStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [selectedQueryId, setSelectedQueryId] = useState<string>('q1_avg_aqi_by_station');

  const fetchStatus = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.processingStatus();
      setStatusData(res);
      if (res?.spark_queries?.length) {
        setSelectedQueryId((prev) =>
          res.spark_queries.some((q: any) => q.id === prev) ? prev : res.spark_queries[0].id
        );
      }
    } catch (err: any) {
      notify(err.message || 'Failed to load processing status', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus, refreshKey]);

  const handleRunPipeline = async () => {
    setRunning(true);
    try {
      const res = await api.runProcessing();
      setStatusData(res);
      if (res?.spark_queries?.length) {
        setSelectedQueryId(res.spark_queries[0].id);
      }
      notify(
        `Big Data Pipeline finished in ${res.duration_seconds}s via ${res.engine} (${res.records_processed.toLocaleString()} records).`,
        'success'
      );
      onProcessed();
    } catch (err: any) {
      notify(err.message || 'PySpark pipeline execution failed', 'error');
    } finally {
      setRunning(false);
    }
  };

  if (loading && !statusData) return <LoadingSkeleton rows={2} />;

  if (statusData?.status === 'no_dataset') {
    return (
      <>
        <PageHeader
          title="Big Data Processing (PySpark & Spark SQL)"
          subtitle="Distributed DataFrame transformations, Parquet persistence, and Spark SQL analytics"
        />
        <EmptyDatasetState onLoadDemo={onLoadDemo} loadingDemo={loadingDemo} />
      </>
    );
  }

  const activeQuery = statusData?.spark_queries?.find((q) => q.id === selectedQueryId);
  const queryCols =
    activeQuery && activeQuery.rows.length > 0 ? Object.keys(activeQuery.rows[0]) : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Big Data Processing (PySpark & Spark SQL)"
        subtitle="Real PySpark DataFrames, distributed aggregations, Parquet storage, and 10 live Spark SQL queries"
        badge={statusData?.spark_active ? 'Apache PySpark Active' : statusData?.status?.toUpperCase()}
        actions={
          <button
            onClick={handleRunPipeline}
            disabled={running}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-teal-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:opacity-90 transition disabled:opacity-60 shadow-lg shadow-cyan-500/20"
          >
            {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
            {running ? 'Executing Spark Job...' : 'Run PySpark Big Data Pipeline'}
          </button>
        }
      />

      <DemoNoticeBanner isDemo={statusData?.is_demo} />

      {/* Visual Processing Pipeline */}
      <Card
        title="Big Data Analytics Execution Pipeline"
        subtitle="End-to-end distributed data flow from raw CSV ingestion to Parquet analytical storage"
      >
        <div className="flex flex-wrap items-center gap-2.5">
          {(statusData?.pipeline_stages || []).map((st, idx, arr) => (
            <React.Fragment key={st.stage}>
              <div
                className={`flex-1 min-w-[165px] rounded-xl border p-3 ${
                  st.status === 'completed'
                    ? 'border-emerald-500/35 bg-emerald-500/10'
                    : st.status === 'fallback'
                    ? 'border-amber-500/35 bg-amber-500/10'
                    : 'border-slate-800 bg-slate-900/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-white">{st.stage}</span>
                  <CheckCircle2
                    className={`h-4 w-4 shrink-0 ${
                      st.status === 'completed'
                        ? 'text-emerald-400'
                        : st.status === 'fallback'
                        ? 'text-amber-400'
                        : 'text-slate-600'
                    }`}
                  />
                </div>
                <div className="text-[11px] text-slate-300 mt-1 line-clamp-2">{st.detail}</div>
              </div>
              {idx < arr.length - 1 && (
                <ArrowRight className="h-4 w-4 text-cyan-500/60 hidden md:block shrink-0" />
              )}
            </React.Fragment>
          ))}
        </div>
      </Card>

      {/* Telemetry KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Execution Engine"
          value={statusData?.spark_active ? 'Apache PySpark' : statusData?.engine || 'Pending'}
          hint={statusData?.spark_active ? 'Live SparkSession & Spark SQL' : 'Fallback / Not run yet'}
          icon={<Cpu className="h-4 w-4 text-cyan-400" />}
          accent="cyan"
        />
        <StatCard
          label="Records Processed"
          value={(statusData?.records_processed || 0).toLocaleString()}
          hint="Cleaned rows loaded into DataFrame"
          icon={<Database className="h-4 w-4 text-emerald-400" />}
          accent="emerald"
        />
        <StatCard
          label="Monitoring Stations"
          value={statusData?.stations_count || 0}
          hint="Distinct Bengaluru stations"
          icon={<Server className="h-4 w-4 text-teal-400" />}
          accent="teal"
        />
        <StatCard
          label="Processing Duration"
          value={`${statusData?.duration_seconds ?? 0}s`}
          hint="Total Spark + Parquet job runtime"
          icon={<Clock className="h-4 w-4 text-indigo-400" />}
          accent="indigo"
        />
      </div>

      {statusData?.error_message && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-200">
          <strong>Execution Note / Fallback Trigger:</strong> {statusData.error_message}
        </div>
      )}

      {/* 10 Spark SQL Queries Interactive Workbench */}
      {statusData?.spark_queries?.length ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <Card
            className="xl:col-span-4"
            title="Spark SQL Analytical Queries (10)"
            subtitle="Select a query to inspect SQL & live results"
          >
            <div className="space-y-1.5">
              {statusData.spark_queries.map((q) => (
                <button
                  key={q.id}
                  onClick={() => setSelectedQueryId(q.id)}
                  className={`w-full text-left rounded-xl border px-3 py-2.5 text-xs transition ${
                    selectedQueryId === q.id
                      ? 'border-cyan-500/50 bg-cyan-500/15 text-cyan-200'
                      : 'border-slate-800 bg-slate-900/60 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <div className="font-semibold flex items-center justify-between gap-2">
                    <span>{q.title}</span>
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
                      {q.row_count} rows
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5 line-clamp-1">{q.description}</div>
                </button>
              ))}
            </div>
          </Card>

          <div className="xl:col-span-8 space-y-6">
            {activeQuery && (
              <>
                <Card
                  title={activeQuery.title}
                  subtitle={activeQuery.description}
                  right={
                    <span className="inline-flex items-center gap-1 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-[11px] text-cyan-300">
                      <Code2 className="h-3.5 w-3.5" /> TempView: air_quality
                    </span>
                  }
                >
                  <div className="rounded-xl border border-slate-800 bg-[#050912] p-4 font-mono text-xs text-emerald-300 overflow-x-auto">
                    <div className="flex items-center gap-1.5 text-slate-500 mb-2 text-[11px]">
                      <Terminal className="h-3.5 w-3.5" /> Spark SQL Statement
                    </div>
                    <pre className="whitespace-pre-wrap leading-relaxed">{activeQuery.sql}</pre>
                  </div>
                </Card>

                <Card
                  title="Query Execution Output"
                  subtitle={`Returned ${activeQuery.row_count} row(s) from ${statusData.engine}`}
                >
                  <div className="overflow-x-auto max-h-96">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-800 text-slate-400 sticky top-0 bg-[#0d1627]">
                        <tr>
                          {queryCols.map((col) => (
                            <th key={col} className="py-2 pr-4 font-semibold whitespace-nowrap">
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/60">
                        {activeQuery.rows.map((row, idx) => (
                          <tr key={idx} className="hover:bg-slate-800/30">
                            {queryCols.map((col) => (
                              <td key={col} className="py-2 pr-4 whitespace-nowrap text-slate-200">
                                {row[col] === null || row[col] === undefined ? '—' : String(row[col])}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Card>
              </>
            )}
          </div>
        </div>
      ) : (
        <Card>
          <div className="text-center py-8">
            <p className="text-sm text-slate-300">
              Click <strong>Run PySpark Big Data Pipeline</strong> above to execute distributed
              transformations, store Parquet output, and run all 10 Spark SQL queries.
            </p>
          </div>
        </Card>
      )}
    </div>
  );
};
