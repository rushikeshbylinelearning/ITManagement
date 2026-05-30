// src/App.jsx

import React, { Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import Layout from '@/components/Layout';
import {
  AuthPages,
  DashboardPages,
  InventoryPages,
  ManagementPages,
  AdminPages,
} from './pages/lazy';

const { LoginUnified, RegisterPage } = AuthPages;
const ScannerPage = React.lazy(() => import('./pages/ScannerPage'));
const { DashboardPage, MyAnalyticsPage } = DashboardPages;
const {
  InventoryPage,
  RoboticsInventoryPage,
  HRInventoryPage,
  SystemsPage,
  SystemDetailPage,
} = InventoryPages;
const { UserListPage, TicketListPage, AllocationPage, InquiryListPage } = ManagementPages;
const { ManageComponentTypes } = AdminPages;

const PageLoadingSpinner = ({ message = 'Loading page...' }) => (
  <div className="page-loading-spinner" role="status" aria-live="polite">
    <div className="page-loading-spinner-ring" aria-hidden />
    <span className="page-loading-spinner-text">{message}</span>
  </div>
);

const getLoadingMessage = (pathname) => {
  if (pathname.includes('/inventory')) return 'Loading inventory management...';
  if (pathname.includes('/dashboard')) return 'Loading dashboard...';
  if (pathname.includes('/tickets')) return 'Loading ticket system...';
  if (pathname.includes('/users')) return 'Loading user management...';
  if (pathname.includes('/admin')) return 'Loading admin panel...';
  if (pathname.includes('/analytics')) return 'Loading analytics...';
  return 'Loading page...';
};

const ProtectedRoute = ({ children }) => {
  const user = sessionStorage.getItem('user');
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return children;
};

const AppContent = () => {
  const location = useLocation();

  return (
    <Suspense fallback={<PageLoadingSpinner message={getLoadingMessage(location.pathname)} />}>
      <Routes>
        <Route path="/login" element={<LoginUnified />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/scanner" element={<ScannerPage />} />

        <Route element={<ProtectedRoute><Layout /></ProtectedRoute>}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/inventory" element={<InventoryPage />} />
          <Route path="/robotics-inventory" element={<RoboticsInventoryPage />} />
          <Route path="/my-analytics" element={<MyAnalyticsPage />} />
          <Route path="/systems" element={<SystemsPage />} />
          <Route path="/systems/new" element={<SystemDetailPage isNew />} />
          <Route path="/systems/:id" element={<SystemDetailPage />} />
          <Route path="/allocations" element={<AllocationPage />} />
          <Route path="/tickets" element={<TicketListPage />} />
          <Route path="/users" element={<UserListPage />} />
          <Route path="/admin/manage-data" element={<ManageComponentTypes />} />
          <Route path="/inquiries" element={<InquiryListPage />} />
          <Route path="/hr" element={<HRInventoryPage />} />
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
        </Route>
      </Routes>
    </Suspense>
  );
};

function App() {
  return (
    <Router>
      <AppContent />
    </Router>
  );
}

export default App;
