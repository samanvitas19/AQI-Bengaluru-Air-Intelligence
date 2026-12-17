import React from 'react';
import { motion } from 'framer-motion';
import { AlertTriangle, Database, Loader2, Upload } from 'lucide-react';
import { Link } from 'react-router-dom';

export const PageHeader: React.FC<{
  title: string;
  subtitle: string;
  badge?: string;
  actions?: React.ReactNode;
}> = ({ title, subtitle, badge, actions }) => (
  <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
    <div>
      <div className="flex items-center gap-2.5">
        <h1 className="text-2xl font-bold tracking-tight text-white">{title}</h1>
        {badge && (
          <span className="rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-0.5 text-xs font-medium text-cyan-300">
            {badge}
          </span>
        )}
      </div>
      <p className="text-sm text-slate-400 mt-1">{subtitle}</p>
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
  </div>
);

export const Card: React.FC<{
  children: React.ReactNode;
  className?: string;
  title?: string;
  subtitle?: string;
  right?: React.ReactNode;
}> = ({ children, className = '', title, subtitle, right }) => (
  <motion.div
    initial={{ opacity: 0, y: 8 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.25 }}
    className={`rounded-2xl border border-slate-800/80 bg-[#0d1627]/90 backdrop-blur-sm p-5 shadow-lg shadow-black/20 ${className}`}
  >
    {(title || right) && (
      <div className="flex items-start justify-between gap-3 mb-4">
        <div>
          {title && <h3 className="text-base font-semibold text-slate-100">{title}</h3>}
          {subtitle && <p className="text-xs text-slate-400 mt-0.5">{subtitle}</p>}
        </div>
        {right}
      </div>
    )}
    {children}
  </motion.div>
);

export const StatCard: React.FC<{
  label: string;
  value: string | number;
  hint?: string;
  icon: React.ReactNode;
  accent?: 'cyan' | 'teal' | 'emerald' | 'amber' | 'rose' | 'indigo';
}> = ({ label, value, hint, icon, accent = 'cyan' }) => {
  const accentMap = {
    cyan: 'from-cyan-500/15 to-transparent border-cyan-500/25 text-cyan-400',
    teal: 'from-teal-500/15 to-transparent border-teal-500/25 text-teal-400',
    emerald: 'from-emerald-500/15 to-transparent border-emerald-500/25 text-emerald-400',
    amber: 'from-amber-500/15 to-transparent border-amber-500/25 text-amber-400',
    rose: 'from-rose-500/15 to-transparent border-rose-500/25 text-rose-400',
    indigo: 'from-indigo-500/15 to-transparent border-indigo-500/25 text-indigo-400',
  };

  return (
    <motion.div
      whileHover={{ y: -2 }}
      transition={{ duration: 0.18 }}
      className={`rounded-2xl border bg-gradient-to-br ${accentMap[accent]} bg-[#0d1627] p-4 shadow-md transition-colors`}
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium uppercase tracking-wider text-slate-400">{label}</span>
        <div className="rounded-lg bg-slate-900/80 p-2 border border-slate-800">{icon}</div>
      </div>
      <div className="mt-2.5 text-2xl font-bold text-white tracking-tight">{value}</div>
      {hint && <div className="mt-1 text-xs text-slate-400 truncate">{hint}</div>}
    </motion.div>
  );
};

export const LoadingSkeleton: React.FC<{ rows?: number }> = ({ rows = 3 }) => (
  <div className="space-y-4 animate-pulse">
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {[1, 2, 3, 4].map((i) => (
        <div key={i} className="h-28 rounded-2xl bg-slate-800/50 border border-slate-800" />
      ))}
    </div>
    {Array.from({ length: rows }).map((_, i) => (
      <div key={i} className="h-64 rounded-2xl bg-slate-800/40 border border-slate-800" />
    ))}
  </div>
);

export const EmptyDatasetState: React.FC<{
  onLoadDemo?: () => void;
  loadingDemo?: boolean;
}> = ({ onLoadDemo, loadingDemo }) => (
  <div className="rounded-2xl border border-dashed border-slate-700 bg-[#0d1627]/70 p-10 text-center max-w-2xl mx-auto my-8">
    <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 mb-4">
      <Database className="h-7 w-7" />
    </div>
    <h2 className="text-xl font-semibold text-white">No Air Quality Dataset Loaded</h2>
    <p className="text-sm text-slate-400 mt-2 max-w-lg mx-auto">
      Upload Bengaluru CPCB/KSPCB monitoring CSV files in Dataset Management, or load the synthetic
      DEMO dataset to explore the full PySpark pipeline, analytics, anomaly detection, and forecasting.
    </p>
    <div className="mt-6 flex flex-wrap justify-center gap-3">
      <Link
        to="/datasets"
        className="inline-flex items-center gap-2 rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400 transition"
      >
        <Upload className="h-4 w-4" />
        Upload CSV Dataset
      </Link>
      {onLoadDemo && (
        <button
          onClick={onLoadDemo}
          disabled={loadingDemo}
          className="inline-flex items-center gap-2 rounded-xl border border-teal-500/40 bg-teal-500/10 px-4 py-2.5 text-sm font-semibold text-teal-300 hover:bg-teal-500/20 transition disabled:opacity-60"
        >
          {loadingDemo && <Loader2 className="h-4 w-4 animate-spin" />}
          Load Synthetic DEMO Dataset
        </button>
      )}
    </div>
  </div>
);

export const DemoNoticeBanner: React.FC<{ isDemo?: boolean }> = ({ isDemo }) => {
  if (!isDemo) return null;
  return (
    <div className="mb-5 flex items-center gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
      <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
      <span>
        <strong>DEMO DATA ACTIVE:</strong> Currently displaying synthetic demonstration records generated for testing.
        Upload real CPCB / KSPCB Bengaluru station CSVs in{' '}
        <Link to="/datasets" className="underline font-semibold hover:text-white">
          Dataset Management
        </Link>{' '}
        for actual monitoring-station observations.
      </span>
    </div>
  );
};
