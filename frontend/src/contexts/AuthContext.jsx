import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { authAPI } from '@/services/api';
import { initSocket, disconnectSocket } from '@/services/socket';

const AuthContext = createContext(null);

const normalizeUser = (user) => {
  if (!user) return null;
  return {
    ...user,
    id: user.id || user._id,
    _id: user._id || user.id,
    name: user.name || user.fullName,
    fullName: user.fullName || user.name,
  };
};

const readCachedUser = () => {
  try {
    return normalizeUser(JSON.parse(localStorage.getItem('user')));
  } catch {
    return null;
  }
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(readCachedUser);
  const [loading, setLoading] = useState(true);

  const persistSession = useCallback((nextUser, token) => {
    const normalized = normalizeUser(nextUser);
    setUser(normalized);
    localStorage.setItem('user', JSON.stringify(normalized));
    if (token) localStorage.setItem('token', token);
    return normalized;
  }, []);

  const clearSession = useCallback(() => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
    disconnectSocket();
  }, []);

  const checkSession = useCallback(async () => {
    try {
      const response = await authAPI.checkSession();
      const authenticated =
        response.data.authenticated === true ||
        response.data.isAuthenticated === true;

      if (authenticated && response.data.user) {
        persistSession(response.data.user);
        initSocket();
      } else {
        clearSession();
      }
    } catch (error) {
      console.error('Session check failed:', error);
      // Keep a cached login during temporary network failures. An actual
      // invalid token is reported as an authenticated:false response above.
      if (!localStorage.getItem('token')) clearSession();
    } finally {
      setLoading(false);
    }
  }, [clearSession, persistSession]);

  // Validate the persisted JWT/cookie before rendering protected routes.
  useEffect(() => {
    checkSession();
  }, [checkSession]);

  const login = async (credentials) => {
    const response = await authAPI.login(credentials);
    persistSession(response.data.user, response.data.token);
    initSocket();
    return response;
  };

  const register = async (userData) => {
    const response = await authAPI.register({
      ...userData,
      name: userData.name || userData.fullName,
    });
    persistSession(response.data.user, response.data.token);
    initSocket();
    return response;
  };

  const logout = async () => {
    try {
      await authAPI.logout();
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      clearSession();
    }
  };

  const updateProfile = async (updates) => {
    const response = await authAPI.updateProfile(updates);
    persistSession(response.data.user);
    return response;
  };

  const value = {
    user,
    loading,
    login,
    register,
    logout,
    updateProfile,
    isAuthenticated: !!user,
    isAdmin: ['admin', 'super_admin'].includes(user?.role),
    isSuperAdmin: user?.role === 'super_admin',
    isManager: ['manager', 'admin', 'super_admin'].includes(user?.role),
    isStaff: ['admin', 'manager', 'technician', 'super_admin'].includes(user?.role),
    isViewer: user?.role === 'viewer',
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
}
