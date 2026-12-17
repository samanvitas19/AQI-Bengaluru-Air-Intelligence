import React, { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { api } from './api/client';
import { Layout } from './components/Layout';
import { ToastProvider, useToast } from './components/Toast';
import { AboutProject } from './pages/AboutProject';
import { AnomalyDetection } from './pages/AnomalyDetection';
import { BigDataProcessing } from './pages/BigDataProcessing';
import { DatasetManagement } from './pages/DatasetManagement';
import { Forecasting } from './pages/Forecasting';
import { InsightsReports } from './pages/InsightsReports';
import { OverviewDashboard } from './pages/OverviewDashboard';
import { PollutantAnalysis } from './pages/PollutantAnalysis';
import { SpatialAnalysis } from './pages/SpatialAnalysis';
import { TemporalAnalysis } from './pages/TemporalAnalysis';
import { DatasetMeta } from './types';

const AppShell: React.FC = () => {
  const { notify } = useToast();
  const [activeDataset, setActiveDataset] = useState<DatasetMeta | null>(null);
  const [stations, setStations] = useState<string[]>([]);
  const [loadingDemo, setLoadingDemo] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const syncDatasetMeta = useCallback(async () => {
    try {
      const res = await api.datasetOverview();
      if (res?.has_dataset) {
        setActiveDataset(res.active_dataset);
        setStations(res.stations || []);
      } else {
        setActiveDataset(null);
        setStations([]);
      }
    } catch {
      // Backend may be starting up
    }
  }, []);

  useEffect(() => {
    syncDatasetMeta();
  }, [syncDatasetMeta]);

  const handleRefresh = () => {
    syncDatasetMeta();
    setRefreshKey((k) => k + 1);
    notify('Dashboard synchronized with backend.', 'info');
  };

  const handleDatasetChanged = () => {
    syncDatasetMeta();
    setRefreshKey((k) => k + 1);
  };

  const handleLoadDemo = async () => {
    setLoadingDemo(true);
    try {
      await api.loadDemoDataset(true);
      notify('Loaded synthetic DEMO dataset and ran PySpark pipeline.', 'success');
      handleDatasetChanged();
    } catch (err: any) {
      notify(err.message || 'Failed to load demo dataset', 'error');
    } finally {
      setLoadingDemo(false);
    }
  };

  return (
    <Layout
      activeDataset={activeDataset}
      onRefresh={handleRefresh}
      onLoadDemo={handleLoadDemo}
      loadingDemo={loadingDemo}
    >
      <Routes>
        <Route
          path="/"
          element={
            <OverviewDashboard
              stations={stations}
              onLoadDemo={handleLoadDemo}
              loadingDemo={loadingDemo}
              refreshKey={refreshKey}
            />
          }
        />
        <Route
          path="/datasets"
          element={<DatasetManagement onDatasetChanged={handleDatasetChanged} />}
        />
        <Route
          path="/processing"
          element={
            <BigDataProcessing
              onLoadDemo={handleLoadDemo}
              loadingDemo={loadingDemo}
              onProcessed={handleDatasetChanged}
              refreshKey={refreshKey}
            />
          }
        />
        <Route
          path="/temporal"
          element={
            <TemporalAnalysis
              stations={stations}
              onLoadDemo={handleLoadDemo}
              loadingDemo={loadingDemo}
              refreshKey={refreshKey}
            />
          }
        />
        <Route
          path="/spatial"
          element={
            <SpatialAnalysis
              stations={stations}
              onLoadDemo={handleLoadDemo}
              loadingDemo={loadingDemo}
              refreshKey={refreshKey}
            />
          }
        />
        <Route
          path="/pollutants"
          element={
            <PollutantAnalysis
              stations={stations}
              onLoadDemo={handleLoadDemo}
              loadingDemo={loadingDemo}
              refreshKey={refreshKey}
            />
          }
        />
        <Route
          path="/anomalies"
          element={
            <AnomalyDetection
              stations={stations}
              onLoadDemo={handleLoadDemo}
              loadingDemo={loadingDemo}
              refreshKey={refreshKey}
            />
          }
        />
        <Route
          path="/forecasting"
          element={
            <Forecasting
              stations={stations}
              onLoadDemo={handleLoadDemo}
              loadingDemo={loadingDemo}
              refreshKey={refreshKey}
            />
          }
        />
        <Route
          path="/reports"
          element={
            <InsightsReports
              onLoadDemo={handleLoadDemo}
              loadingDemo={loadingDemo}
              refreshKey={refreshKey}
            />
          }
        />
        <Route path="/about" element={<AboutProject />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
};

export function App() {
  return (
    <ToastProvider>
      <BrowserRouter>
        <AppShell />
      </BrowserRouter>
    </ToastProvider>
  );
}

export default App;
