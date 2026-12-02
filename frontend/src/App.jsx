import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from '@/contexts/AuthContext';
import { PrivateRoute } from '@/components/PrivateRoute';
import { Layout, ToastContainer } from '@/components/ui';
import {
  LoginPage,
  RegisterPage,
  DashboardPage,
  WorkstationsPage,
  WorkstationDetailsPage,
  EmployeeKitPage,
  InventoryPage,
  HRInventoryPage,
  RoboticsInventoryPage,
  UsersPage,
  AllocationsPage,
  SoftwareAccountsSheetPage,
  SettingsPage,
  DeviceTypesTestPage,
  NotFoundPage,
} from '@/pages';

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          {/* Public Routes */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          {/* Protected Routes with Layout */}
          <Route
            path="/*"
            element={
              <PrivateRoute>
                <Layout>
                  <Routes>
                    {/* Redirect root to dashboard */}
                    <Route path="/" element={<Navigate to="/dashboard" replace />} />

                    {/* Main Dashboard */}
                    <Route path="/dashboard" element={<DashboardPage />} />

                    {/* Workstations */}
                    <Route path="/workstations" element={<WorkstationsPage />} />
                    <Route path="/workstations/employee/:userId" element={<EmployeeKitPage />} />
                    <Route path="/workstations/:id" element={<WorkstationDetailsPage />} />

                    {/* Inventory Management */}
                    <Route path="/inventory" element={<InventoryPage />} />
                    <Route path="/inventory/hr" element={<HRInventoryPage />} />
                    <Route path="/inventory/robotics" element={<RoboticsInventoryPage />} />

                    {/* Users Management (Admin/Manager only) */}
                    <Route
                      path="/users"
                      element={
                        <PrivateRoute requireManager>
                          <UsersPage />
                        </PrivateRoute>
                      }
                    />

                    {/* Allocations */}
                    <Route path="/allocations" element={<AllocationsPage />} />

                    {/* Accounts & Logins Excel Sheet */}
                    <Route path="/accounts-sheet" element={<SoftwareAccountsSheetPage />} />

                    {/* Settings (Admin/Super Admin only) */}
                    <Route
                      path="/settings"
                      element={
                        <PrivateRoute requireAdmin>
                          <SettingsPage />
                        </PrivateRoute>
                      }
                    />

                    {/* Device Types Test Page */}
                    <Route path="/test-device-types" element={<DeviceTypesTestPage />} />

                    {/* 404 Not Found */}
                    <Route path="*" element={<NotFoundPage />} />
                  </Routes>
                </Layout>
              </PrivateRoute>
            }
          />
        </Routes>

        {/* Global Toast Container */}
        <ToastContainer />
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
