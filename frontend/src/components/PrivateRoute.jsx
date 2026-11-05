import { Navigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { PageSpinner } from '@/components/ui';

/**
 * PrivateRoute wrapper component
 * Protects routes that require authentication
 * Optionally checks for admin or manager roles
 */
export function PrivateRoute({ children, requireAdmin = false, requireManager = false }) {
  const { user, loading, isAdmin, isSuperAdmin, isManager } = useAuth();

  if (loading) {
    return <PageSpinner />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (requireAdmin && !isAdmin && !isSuperAdmin) {
    return <Navigate to="/dashboard" replace />;
  }

  if (requireManager && !isManager) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}
