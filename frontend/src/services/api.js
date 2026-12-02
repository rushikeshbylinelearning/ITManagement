import axios from 'axios';

/**
 * API Service Layer
 * Centralized axios configuration with auth handling
 */

// Get backend URL based on environment
const getBackendURL = () => {
  return import.meta.env.DEV 
    ? 'http://localhost:5001/api' 
    : 'https://itmanagement.bylinelms.com/api';
};

// Create axios instance
const api = axios.create({
  baseURL: getBackendURL(),
  withCredentials: true, // Send cookies with requests
  timeout: 30000, // 30 seconds default timeout
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor
api.interceptors.request.use(
  (config) => {
    // Add auth token from localStorage if exists
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor
api.interceptors.response.use(
  (response) => {
    return response;
  },
  (error) => {
    // Handle 401 Unauthorized - clear session and redirect to login
    if (error.response?.status === 401) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      
      // Only redirect if not already on login page
      if (!window.location.pathname.includes('/login')) {
        window.location.href = '/login';
      }
    }
    
    return Promise.reject(error);
  }
);

// API methods
export const authAPI = {
  login: (credentials) => api.post('/auth/login', credentials),
  register: (userData) => api.post('/auth/register', userData),
  logout: () => api.post('/auth/logout'),
  getMe: () => api.get('/auth/me'),
  checkSession: () => api.get('/auth/session'),
  updateProfile: (data) => api.put('/auth/profile', data),
  changePassword: (data) => api.put('/auth/change-password', data),
  ssoLogin: (token) => api.post('/auto-login', { token }),
};

export const scannerAPI = {
  resolve: (code) => api.get('/scanner/resolve', { params: { q: code } }),
};

export const assetsAPI = {
  getAll: (params) => api.get('/assets', { params }),
  getById: (id) => api.get(`/assets/${id}`),
  create: (data) => api.post('/assets', data),
  update: (id, data) => api.put(`/assets/${id}`, data),
  delete: (id) => api.delete(`/assets/${id}`),
  generateQR: (id) => api.post(`/assets/${id}/qr`),
  exportCSV: () => api.get('/assets/export/csv', { responseType: 'blob' }),
  getStatistics: () => api.get('/assets/statistics/summary'),
};

export const usersAPI = {
  getAll: (params) => api.get('/users', { params }),
  getById: (id) => api.get(`/users/${id}`),
  update: (id, data) => api.put(`/users/${id}`, data),
  delete: (id) => api.delete(`/users/${id}`),
};

export const dashboardAPI = {
  getStats: () => api.get('/dashboard/stats'),
  getMyStats: () => api.get('/dashboard/my-stats'),
  getWeeklyTrends: () => api.get('/dashboard/trends/weekly'),
};

export const inventoryAPI = {
  getAll: (params) => api.get('/inventory', { params }),
  getBrands: (params) => api.get('/inventory/brands', { params }),
  getById: (id) => api.get(`/inventory/${id}`),
  create: (data) => api.post('/inventory', data),
  update: (id, data) => api.put(`/inventory/${id}`, data),
  delete: (id, data) => api.delete(`/inventory/${id}`, { data }),
  exportCSV: () => api.get('/inventory/export/csv', { responseType: 'blob' }),
  checkAllocationHistory: (id) => api.get(`/inventory/${id}/allocation-history`),
  // New asset management endpoints
  bulkImportPreview: (formData) => api.post('/inventory/bulk-import', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 120000,
  }),
  bulkImportConfirm: (data) => api.post('/inventory/bulk-import/confirm', data, {
    timeout: 120000,
  }),
  downloadTemplate: () => api.get('/inventory/template', { responseType: 'blob' }),
  exportExcel: () => api.get('/inventory/export/excel', { responseType: 'blob' }),
  generateQR: (id) => api.post(`/inventory/${id}/qr`),
  uploadBillImage: (file) => {
    const formData = new FormData();
    formData.append('billImage', file);
    return api.post('/inventory/bill-image', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  getBillImageBlob: (fileId) =>
    api.get(`/inventory/bill-image/${fileId}`, { responseType: 'blob' }),
  deleteBillImage: (fileId) => api.delete(`/inventory/bill-image/${fileId}`),
};

export const hrInventoryAPI = {
  getAll: (params) => api.get('/hr-inventory', { params }),
  create: (data) => api.post('/hr-inventory', data),
  update: (id, data) => api.put(`/hr-inventory/${id}`, data),
  delete: (id) => api.delete(`/hr-inventory/${id}`),
};

export const roboticsInventoryAPI = {
  getAll: (params) => api.get('/robotics-inventory', { params }),
  create: (data) => api.post('/robotics-inventory', data),
  update: (id, data) => api.put(`/robotics-inventory/${id}`, data),
  delete: (id) => api.delete(`/robotics-inventory/${id}`),
};

export const workstationsAPI = {
  getAll: (params) => api.get('/workstations', { params }),
  getById: (id) => api.get(`/workstations/${id}`),
  create: (data) => api.post('/workstations', data),
  update: (id, data) => api.put(`/workstations/${id}`, data),
  generateQR: (id) => api.post(`/workstations/${id}/qr`),
  searchAssets: (params) => api.get('/workstations/assets/search', { params }),
  accessoryTypes: () => api.get('/workstations/accessory-types'),
  accessoryStock: () => api.get('/workstations/accessories/stock'),
  exceptions: () => api.get('/workstations/exceptions'),
  addComponent: (id, data) => api.post(`/workstations/${id}/components`, data),
  updateComponent: (id, componentId, data) =>
    api.patch(`/workstations/${id}/components/${componentId}`, data),
  replaceComponent: (id, componentId, data) =>
    api.post(`/workstations/${id}/components/${componentId}/replace`, data),
  addAccessory: (id, data) => api.post(`/workstations/${id}/accessories`, data),
  updateAccessory: (id, accessoryId, data) =>
    api.patch(`/workstations/${id}/accessories/${accessoryId}`, data),
  returnAccessory: (id, accessoryId, data) =>
    api.post(`/workstations/${id}/accessories/${accessoryId}/return`, data),
  allocate: (id, data) => api.post(`/workstations/${id}/allocate`, data),
  transfer: (id, data) => api.post(`/workstations/${id}/transfer`, data),
  returnKit: (id, data) => api.post(`/workstations/${id}/return`, data),
  acknowledge: (id, data) => api.post(`/workstations/${id}/acknowledge`, data),
  addSoftware: (id, data) => api.post(`/workstations/${id}/software`, data),
  removeSoftware: (id, softwareId) =>
    api.delete(`/workstations/${id}/software/${softwareId}`),
  checklist: (id) => api.get(`/workstations/${id}/checklist`),
  exportReport: (params) =>
    api.get('/workstations/report', { params, responseType: 'blob' }),
};

export const allocationsAPI = {
  getAll: (params) => api.get('/allocations', { params }),
  getById: (id) => api.get(`/allocations/${id}`),
  exportReport: (params) =>
    api.get('/allocations/export', { params, responseType: 'blob' }),
  create: (data) => api.post('/allocations', data),
  importExcel: (file, { replace = false } = {}) => {
    const formData = new FormData();
    formData.append('file', file);
    if (replace) formData.append('replace', 'true');
    return api.post('/allocations/import', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 120000,
    });
  },
  update: (id, data) => api.put(`/allocations/${id}`, data),
  delete: (id) => api.delete(`/allocations/${id}`),
  returnItem: (id, data) => api.put(`/allocations/${id}/return`, data),
  replaceItem: (id, data) => api.put(`/allocations/${id}/replace`, data),
  bulkDelete: (ids) => api.post('/allocations/bulk-delete', { ids }),
  bulkUpdate: (ids, updates) => api.put('/allocations/bulk-update', { ids, updates }),
  bulkExport: (ids) => api.post('/allocations/bulk-export', { ids }, { responseType: 'blob' }),
};

export const employeeKitsAPI = {
  getAll: (params) => api.get('/employee-kits', { params }),
  getByUser: (userId) => api.get(`/employee-kits/${userId}`),
};

export const softwareAccountsAPI = {
  getAll: (params) => api.get('/software-accounts', { params }),
  create: (data) => api.post('/software-accounts', data),
  importExcel: (file) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.post('/software-accounts/import', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 120000,
    });
  },
  update: (id, data) => api.put(`/software-accounts/${id}`, data),
  delete: (id) => api.delete(`/software-accounts/${id}`),
  bulkDelete: (ids) => api.post('/software-accounts/bulk-delete', { ids }),
};

export const uploadAPI = {
  single: (file) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.post('/upload/single', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 60000, // 60 seconds for uploads
    });
  },
  image: (file) => {
    const formData = new FormData();
    formData.append('image', file);
    return api.post('/upload/image', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 60000,
    });
  },
};

export const settingsAPI = {
  getDeviceTypes: () => api.get('/settings/device-types'),
  createDeviceType: (data) => api.post('/settings/device-types', data),
  updateDeviceType: (id, data) => api.put(`/settings/device-types/${id}`, data),
  deleteDeviceType: (id) => api.delete(`/settings/device-types/${id}`),
  toggleDeviceType: (id) => api.patch(`/settings/device-types/${id}/toggle`),
  reorderDeviceTypes: (orderArray) => api.put('/settings/device-types/reorder', { items: orderArray }),
  getGeneralSettings: () => api.get('/settings/general'),
  updateGeneralSettings: (data) => api.put('/settings/general', data),
};

export default api;
