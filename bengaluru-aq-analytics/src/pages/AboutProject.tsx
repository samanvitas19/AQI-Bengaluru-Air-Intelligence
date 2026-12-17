import React from 'react';
import {
  ArrowRight,
  BookOpen,
  Cpu,
  Database,
  FileSpreadsheet,
  GraduationCap,
  Layers,
} from 'lucide-react';
import { api } from '../api/client';
import { Card, PageHeader } from '../components/UI';

const RESEARCH_QUESTIONS = [
  {
    id: 'RQ1',
    question: 'How does air quality vary across different locations in Bengaluru?',
    module: 'Spatial / Station-Wise Analysis & Spark SQL Q1, Q2, Q6',
  },
  {
    id: 'RQ2',
    question: 'How does air quality vary by hour, day and season?',
    module: 'Temporal Analysis & Spark SQL Q3, Q4, Q5',
  },
  {
    id: 'RQ3',
    question: 'Which pollutants contribute to poor AQI?',
    module: 'Pollutant & Pearson Correlation Analysis',
  },
  {
    id: 'RQ4',
    question: 'Can abnormal pollution spikes be detected automatically?',
    module: 'Anomaly Detection (IQR & Z-Score)',
  },
  {
    id: 'RQ5',
    question: 'Can future PM2.5 levels or AQI be forecasted?',
    module: 'Forecasting (Persistence, Moving Average & Ridge Lag)',
  },
];

export const AboutProject: React.FC = () => {
  return (
    <div className="space-y-6">
      <PageHeader
        title="About Project"
        subtitle="Bengaluru Air Quality Analysis and Forecasting Using Big Data Analytics"
        badge="BMS College of Engineering"
      />

      <Card>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 text-xs font-semibold text-cyan-300">
              <GraduationCap className="h-4 w-4" />
              Department of Artificial Intelligence and Data Science
            </div>
            <h2 className="text-xl font-bold text-white">
              Bengaluru Air Quality Analysis and Forecasting Using Big Data Analytics
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Bengaluru&apos;s continuous ambient air quality monitoring stations (CAAQMS) operated by
              KSPCB and CPCB generate high-volume, time-dependent multi-pollutant series. This
              platform provides an end-to-end Big Data pipeline for ingestion, validation,
              PySpark DataFrame transformation, Spark SQL querying, statistical anomaly detection,
              and out-of-sample forecasting.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 text-xs space-y-1.5 min-w-[240px]">
            <div className="font-semibold text-teal-300 uppercase tracking-wider">Technology Stack</div>
            <div className="text-slate-300">Frontend: React, Vite, TypeScript, Tailwind, Recharts</div>
            <div className="text-slate-300">Backend: Python, FastAPI, Scikit-learn, ReportLab</div>
            <div className="text-slate-300">Big Data: Apache Spark, PySpark, Spark SQL</div>
            <div className="text-slate-300">Storage: CSV, Apache Parquet, SQLite</div>
          </div>
        </div>
      </Card>

      {/* Architecture */}
      <Card
        title="End-to-End System Architecture"
        subtitle="Data flow from multi-station raw CSVs to interactive analytics"
      >
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          {[
            { label: 'React + TypeScript UI', sub: '10 Interactive Modules', icon: Layers },
            { label: 'FastAPI REST Layer', sub: 'Validation, CORS & Swagger', icon: Cpu },
            { label: 'PySpark & Spark SQL', sub: 'Distributed DataFrames & 10 Queries', icon: Cpu },
            { label: 'Parquet & SQLite Storage', sub: 'Analytical & Metadata Persistence', icon: Database },
            { label: 'ML, Anomaly & PDF Engine', sub: 'IQR, Baselines & ReportLab', icon: BookOpen },
          ].map((step, i, arr) => {
            const Icon = step.icon;
            return (
              <React.Fragment key={step.label}>
                <div className="flex-1 min-w-[165px] rounded-xl border border-cyan-500/25 bg-slate-900/80 p-3.5">
                  <Icon className="h-4 w-4 text-cyan-400 mb-1.5" />
                  <div className="font-semibold text-white">{step.label}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{step.sub}</div>
                </div>
                {i < arr.length - 1 && (
                  <ArrowRight className="h-4 w-4 text-cyan-500/60 hidden md:block shrink-0" />
                )}
              </React.Fragment>
            );
          })}
        </div>
      </Card>

      {/* Research Questions */}
      <Card title="Research Questions & Module Mapping" subtitle="Every dashboard module directly answers RQ1–RQ5">
        <div className="space-y-2.5">
          {RESEARCH_QUESTIONS.map((rq) => (
            <div
              key={rq.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 text-xs"
            >
              <div>
                <span className="font-bold text-cyan-400 mr-2">{rq.id}:</span>
                <span className="text-slate-100 font-medium">{rq.question}</span>
              </div>
              <span className="rounded-lg bg-teal-500/10 border border-teal-500/30 px-2.5 py-1 text-[11px] text-teal-300 shrink-0">
                {rq.module}
              </span>
            </div>
          ))}
        </div>
      </Card>

      {/* Authentic CPCB / KSPCB Acquisition Guide */}
      <Card
        title="How to Obtain Real Bengaluru CPCB / KSPCB Datasets"
        subtitle="Manual CSV export workflow for authentic Bengaluru CAAQMS station data"
        right={
          <a
            href={`${api.baseUrl}/dataset/template`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-cyan-300 hover:border-cyan-500/40"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" /> Download CSV Template
          </a>
        }
      >
        <ol className="list-decimal pl-5 space-y-2 text-xs text-slate-300 leading-relaxed">
          <li>
            Visit the official CPCB Central Control Room (CCR) Continuous Ambient Air Quality portal or
            Karnataka State Pollution Control Board (KSPCB) CAAQMS data portal in your browser.
          </li>
          <li>
            Select State: <strong>Karnataka</strong>, City: <strong>Bengaluru</strong>, and choose
            monitoring stations such as <em>Jayanagar 5th Block, Bapuji Nagar, BTM Layout, Hebbal,
            Peenya, Central Silk Board, Kadabesanahalli, or Hombegowda Nagar</em>.
          </li>
          <li>
            Choose hourly granularity and export the data in <strong>CSV</strong> format (either one
            combined file or separate CSVs per station).
          </li>
          <li>
            Upload all exported CSV files together in <strong>Dataset Management</strong>. The
            ingestion engine automatically normalizes CPCB column aliases (e.g. <code>From Date</code>,
            <code>PM2.5</code>, <code>PM10</code>, <code>NO2</code>, <code>SO2</code>, <code>Ozone/O3</code>,
            <code>AQI</code>) and merges multiple station files.
          </li>
        </ol>
      </Card>
    </div>
  );
};
