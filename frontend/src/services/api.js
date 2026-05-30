import axios from 'axios';

// Determine the correct backend URL based on environment
const getBackendURL = () => {
  // Check if we're in development mode
  if (import.meta.env.DEV) {
    return 'http://localhost:5001/api'; // Local development
  }
  // Production mode - use the production domain
  return 'https://itmanagement.bylinelms.com/api';
};

// Create Axios instance with dynamic backend URL
const api = axios.create({
  baseURL: getBackendURL(),
  withCredentials: true,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  }
});

// Log the backend URL being used (for debugging)
console.log('🔧 API Configuration:', {
  baseURL: api.defaults.baseURL,
  withCredentials: api.defaults.withCredentials,
  timeout: api.defaults.timeout,
  environment: import.meta.env.DEV ? 'development' : 'production'
});

// Add request interceptor for debugging
api.interceptors.request.use(
  (config) => {
    console.log('🚀 API Request:', {
      method: config.method?.toUpperCase(),
      url: config.url,
      baseURL: config.baseURL,
      fullURL: `${config.baseURL}${config.url}`,
      withCredentials: config.withCredentials,
      timestamp: new Date().toISOString()
    });
    return config;
  },
  (error) => {
    console.error('❌ API Request Error:', error);
    return Promise.reject(error);
  }
);

api.interceptors.response.use(
  (response) => {
    console.log('✅ API Response:', {
      method: response.config.method?.toUpperCase(),
      url: response.config.url,
      status: response.status,
      statusText: response.statusText,
      timestamp: new Date().toISOString()
    });
    return response;
  },
  (error) => {
    console.error('❌ API Response Error:', {
      method: error.config?.method?.toUpperCase(),
      url: error.config?.url,
      status: error.response?.status,
      statusText: error.response?.statusText,
      errorMessage: error.message,
      timestamp: new Date().toISOString()
    });
    
    if (error.response && error.response.status === 401) {
      console.error("🔐 Authentication Error: Token is invalid or expired.");
      // Clear local session storage
      sessionStorage.removeItem('user');
      sessionStorage.removeItem('authTimestamp');
      // Only redirect to login if not already on login page
      if (window.location.pathname !== '/login') {
        console.log('🔄 Redirecting to login page');
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export const addUser = (userData) => api.post('/users', userData);
export const deleteUser = (userId) => api.delete(`/users/${userId}`);
export const updateUser = (userId, updateData) => {
  return api.put(`/users/${userId}`, updateData);
};
export const updateUserRole = (userId, role) => api.put(`/users/${userId}/role`, { role });
// --- INQUIRY FUNCTIONS ---
export const createInquiry = (data) => api.post('/inquiries', data);
export const getAllInquiries = () => api.get('/inquiries');
export const getUserInquiries = (userId) => api.get(`/inquiries/user/${userId}`);
export const updateInquiryStatus = (id, status) => api.patch(`/inquiries/${id}`, { status });
export const deleteInquiry = (id) => api.delete(`/inquiries/${id}`);

export default api;