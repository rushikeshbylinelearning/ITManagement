import { useState, useEffect } from 'react';
import { settingsAPI } from '@/services/api';
import { Card, CardContent, Button, Spinner } from '@/components/ui';

/**
 * Test page to debug device types API
 * Navigate to /test-device-types to use this page
 */
export function DeviceTypesTestPage() {
  const [deviceTypes, setDeviceTypes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [rawResponse, setRawResponse] = useState(null);

  const fetchDeviceTypes = async () => {
    setLoading(true);
    setError(null);
    setRawResponse(null);
    
    try {
      console.log('🔍 Testing device types API...');
      console.log('API URL:', import.meta.env.VITE_API_URL);
      
      const response = await settingsAPI.getDeviceTypes();
      
      console.log('✅ Response received:', response);
      console.log('Response data:', response.data);
      
      setRawResponse(JSON.stringify(response.data, null, 2));
      
      const types = response.data.deviceTypes || [];
      console.log('Device types array:', types);
      console.log('Number of device types:', types.length);
      
      setDeviceTypes(types);
      
      if (types.length === 0) {
        setError('⚠️ API returned empty array');
      }
    } catch (err) {
      console.error('❌ Error fetching device types:', err);
      console.error('Error response:', err.response);
      console.error('Error data:', err.response?.data);
      console.error('Error status:', err.response?.status);
      
      let errorMsg = 'Failed to fetch device types';
      if (err.response?.status === 401) {
        errorMsg = '🔒 Authentication error (401) - User not logged in or token expired';
      } else if (err.response?.status === 403) {
        errorMsg = '🚫 Authorization error (403) - User does not have permission';
      } else if (err.response?.status === 404) {
        errorMsg = '❓ Not found (404) - API endpoint does not exist';
      } else if (err.response?.status === 500) {
        errorMsg = '💥 Server error (500) - Backend crashed';
      } else if (err.message) {
        errorMsg = `Error: ${err.message}`;
      }
      
      setError(errorMsg);
      setRawResponse(JSON.stringify({
        status: err.response?.status,
        statusText: err.response?.statusText,
        data: err.response?.data,
        message: err.message,
      }, null, 2));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDeviceTypes();
  }, []);

  return (
    <div className="p-8 max-w-4xl mx-auto">
      <h1 className="text-3xl font-bold mb-2">Device Types API Test</h1>
      <p className="text-gray-600 mb-6">
        This page tests the device types API endpoint to debug why the dropdown might be empty.
      </p>

      <div className="mb-6">
        <Button onClick={fetchDeviceTypes} disabled={loading}>
          {loading ? <Spinner size="sm" /> : '🔄 Refresh'}
        </Button>
      </div>

      {error && (
        <Card className="mb-6 border-red-500">
          <CardContent>
            <h3 className="text-red-600 font-semibold mb-2">❌ Error</h3>
            <p className="text-red-800">{error}</p>
          </CardContent>
        </Card>
      )}

      <Card className="mb-6">
        <CardContent>
          <h3 className="font-semibold mb-2">📊 Results</h3>
          <div className="space-y-2">
            <p><strong>API URL:</strong> {import.meta.env.VITE_API_URL || 'Not set'}</p>
            <p><strong>Status:</strong> {loading ? '⏳ Loading...' : deviceTypes.length > 0 ? '✅ Success' : '❌ Failed or Empty'}</p>
            <p><strong>Device Types Count:</strong> {deviceTypes.length}</p>
          </div>
        </CardContent>
      </Card>

      {deviceTypes.length > 0 && (
        <Card className="mb-6">
          <CardContent>
            <h3 className="font-semibold mb-4">📋 Device Types List</h3>
            <div className="space-y-2">
              {deviceTypes.map((dt, index) => (
                <div key={dt._id} className="p-3 bg-gray-50 rounded flex items-center gap-3">
                  <span className="text-2xl">{dt.icon || '📦'}</span>
                  <div>
                    <p className="font-medium">{dt.name}</p>
                    <p className="text-xs text-gray-500">
                      ID: {dt._id} | Sort: {dt.sortOrder} | Active: {dt.isActive ? '✅' : '❌'}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {rawResponse && (
        <Card>
          <CardContent>
            <h3 className="font-semibold mb-2">🔍 Raw API Response</h3>
            <pre className="bg-gray-100 p-4 rounded overflow-auto text-xs">
              {rawResponse}
            </pre>
          </CardContent>
        </Card>
      )}

      <Card className="mt-6 bg-blue-50">
        <CardContent>
          <h3 className="font-semibold mb-2">💡 Troubleshooting</h3>
          <ul className="list-disc list-inside space-y-1 text-sm">
            <li>If you see 401 error: You're not logged in or token expired</li>
            <li>If you see 403 error: You don't have permission (should be rare for this endpoint)</li>
            <li>If you see 404 error: Backend route not registered correctly</li>
            <li>If you see 500 error: Backend crashed, check server console logs</li>
            <li>If count is 0: Device types not seeded, run: <code className="bg-white px-1 py-0.5 rounded">npm run seed:device-types</code></li>
            <li>If API URL is wrong: Check frontend .env file</li>
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}

export default DeviceTypesTestPage;
