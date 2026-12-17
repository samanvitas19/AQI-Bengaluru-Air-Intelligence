import React, { useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Clock,
  Cpu,
  Database,
  FileText,
  Info,
  LayoutDashboard,
  MapPin,
  Menu,
  RefreshCw,
  TrendingUp,
  Wind,
  X,
} from 'lucide-react';
import { DatasetMeta } from '../types';

interface LayoutProps {
  children: React.ReactNode;
  activeDataset: DatasetMeta | null;
  onRefresh: () => void;
  onLoadDemo: () => void;
  loadingDemo: boolean;
}

const NAV_ITEMS = [
  { to: '/', label: 'Overview Dashboard', icon: LayoutDashboard },
  { to: '/datasets', label: 'Dataset Management', icon: Database },
  { to: '/processing', label: 'Big Data Processing', icon: Cpu },
  { to: '/temporal', label: 'Temporal Analysis', icon: Clock },
  { to: '/spatial', label: 'Spatial Analysis', icon: MapPin },
  { to: '/pollutants', label: 'Pollutant Analysis', icon: Activity },
  { to: '/anomalies', label: 'Anomaly Detection', icon: AlertTriangle },
  { to: '/forecasting', label: 'Forecasting', icon: TrendingUp },
  { to: '/reports', label: 'Insights & Reports', icon: FileText },
  { to: '/about', label: 'About Project', icon: Info },
];

export const Layout: React.FC<LayoutProps> = ({
  children,
  activeDataset,
  onRefresh,
  onLoadDemo,
  loadingDemo,
}) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const navContent = (
    <div className="flex flex-col h-full">
      <div className="px-5 py-5 border-b border-slate-800/80">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-cyan-400 to-emerald-500 flex items-center justify-center shadow-lg shadow-cyan-500/20">
            <Wind className="h-5 w-5 text-slate-950" />
          </div>
          <div>
            <div className="text-xs font-bold tracking-wider text-cyan-400 uppercase">
              Bengaluru Air
            </div>
            <div className="text-sm font-bold text-white leading-tight">Intelligence</div>
          </div>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
                  isActive
                    ? 'bg-gradient-to-r from-cyan-500/20 to-teal-500/10 text-cyan-300 border border-cyan-500/30 shadow-sm'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60 border border-transparent'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-800/80 text-xs text-slate-400 space-y-1.5">
        <div className="font-semibold text-slate-300">BMS College of Engineering</div>
        <div>Dept. of AI & Data Science</div>
        <div className="text-[11px] text-slate-500">PySpark • Spark SQL • FastAPI</div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#070d19] text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-slate-800/80 bg-[#0a1120]/95 sticky top-0 h-screen">
        {navContent}
      </aside>

      {/* Mobile Sidebar */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/70" onClick={() => setSidebarOpen(false)} />
          <aside className="relative w-68 max-w-full bg-[#0a1120] border-r border-slate-800 h-full z-10">
            <button
              onClick={() => setSidebarOpen(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
            {navContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#070d19]/85 backdrop-blur-md px-4 lg:px-7 py-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setSidebarOpen(true)}
                className="lg:hidden rounded-lg border border-slate-800 p-2 text-slate-300 hover:bg-slate-800"
                aria-label="Open navigation"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div>
                <div className="text-sm sm:text-base font-bold tracking-wide text-white flex items-center gap-2">
                  <span>BENGALURU AIR INTELLIGENCE</span>
                  <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
                    <BarChart3 className="h-3 w-3" /> BDA Platform
                  </span>
                </div>
                <div className="text-xs text-slate-400">
                  Big Data Analytics | Air Quality Monitoring & Forecasting
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {activeDataset ? (
                <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-1.5 text-xs">
                  <span className="text-slate-400">Active:</span>
                  <span className="font-medium text-slate-100 max-w-[180px] truncate">
                    {activeDataset.name}
                  </span>
                  {activeDataset.is_demo ? (
                    <span className="rounded-md bg-amber-500/20 border border-amber-500/40 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                      DEMO DATA
                    </span>
                  ) : (
                    <span className="rounded-md bg-emerald-500/20 border border-emerald-500/40 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                      USER CSV
                    </span>
                  )}
                </div>
              ) : (
                <button
                  onClick={onLoadDemo}
                  disabled={loadingDemo}
                  className="rounded-xl border border-teal-500/40 bg-teal-500/15 px-3 py-1.5 text-xs font-semibold text-teal-300 hover:bg-teal-500/25 transition disabled:opacity-60"
                >
                  {loadingDemo ? 'Loading Demo...' : 'Load Demo Dataset'}
                </button>
              )}

              <button
                onClick={onRefresh}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white hover:border-slate-700 transition"
                title="Refresh active dataset & dashboard"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Refresh</span>
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-7 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
};
