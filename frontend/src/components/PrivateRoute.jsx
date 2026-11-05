import { Navigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { PageSpinner } from '@/components/ui';

/**
 * PrivateRoute wrapper component
 * Protects routes that require authentication
 * Optionally checks for admin, manager, or staff roles
 */
export function PrivateRoute({ children, requireAdmin = false, requireManager = false, requireStaff = false }) {
  const { user, loading, isAdmin, isSuperAdmin, isManager, isStaff } = useAuth();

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

  if (requireStaff && !isStaff) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}
