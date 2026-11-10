import { useState, useEffect } from 'react';
import {
  Modal,
  Button,
  Input,
  Select,
  Textarea,
  Spinner,
} from '@/components/ui';
import { AlertCircle } from 'lucide-react';
import { inventoryAPI, settingsAPI } from '@/services/api';

const ASSET_STATUSES = [
  'Available',
  'Allocated',
  'Under Repair',
  'Damaged',
  'Retired',
];

const typeNameOf = (deviceTypes, typeId) =>
  deviceTypes.find((dt) => dt._id === typeId)?.name || '';

const nameIncludes = (name, ...parts) => {
  const text = String(name || '').toLowerCase();
  return parts.some((part) => text.includes(part));
};

/**
 * Asset Create/Edit Form Modal
 */
export function AssetFormModal({ isOpen, onClose, item, onSuccess }) {
  const isEdit = !!item;
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [deviceTypes, setDeviceTypes] = useState([]);
  const [loadingDeviceTypes, setLoadingDeviceTypes] = useState(true);
  const [fetchError, setFetchError] = useState(null);
  
  // Form state
  const [trackingMode, setTrackingMode] = useState('individual');
  const [formData, setFormData] = useState({
    bylineDeviceId: '',
    srNo: '',
    deviceType: '',
    name: '',
    brand: '',
    model: '',
    serialNumber: '',
    type: '',
    assetStatus: 'Available',
    location: '',
    purchaseDate: '',
    warrantyExpiry: '',
    warrantyCost: '',
    notes: '',
    // Device-specific fields
    resolution: '',
    refreshRate: '',
    connectionType: '',
    cpuBox: '',
    cpuSerialNo: '',
    processor: '',
    gpu: '',
    ram: '',
    storage: '',
    motherboard: '',
    os: '',
    bayCount: '',
  });

  // Fetch device types function (extracted for retry capability)
  const fetchDeviceTypes = async () => {
    try {
      setLoadingDeviceTypes(true);
      setFetchError(null);
      
      // Pre-flight check: ensure user has auth token
      const token = localStorage.getItem('token');
      if (!token) {
        throw new Error('Authentication required. Please log in again.');
      }
      
      console.log('Fetching device types...');
      const response = await settingsAPI.getDeviceTypes();
      console.log('Device types response:', response.data);
      const types = response.data.deviceTypes || [];
      console.log('Device types array:', types);
      setDeviceTypes(types);
      
      if (types.length === 0) {
        console.warn('No device types returned from API');
      }
    } catch (err) {
      console.error('Failed to fetch device types:', err);
      console.error('Error details:', err.response?.data || err.message);
      
      // Set user-friendly error message
      let errorMessage = 'Failed to load device types';
      if (err.message.includes('Authentication required')) {
        errorMessage = err.message;
      } else if (err.response?.status === 401) {
        errorMessage = 'Authentication failed. Please log in again.';
      } else if (err.message === 'Network Error' || !err.response) {
        errorMessage = 'Network error. Please check your connection and try again.';
      } else if (err.response?.data?.msg) {
        errorMessage = `Failed to load device types: ${err.response.data.msg}`;
      } else {
        errorMessage = `Failed to load device types: ${err.message}`;
      }
      
      setFetchError(errorMessage);
    } finally {
      setLoadingDeviceTypes(false);
    }
  };

  // Fetch device types from Settings whenever the modal opens
  useEffect(() => {
    if (isOpen) {
      fetchDeviceTypes();
    }
  }, [isOpen]);

  useEffect(() => {
    if (item && deviceTypes.length > 0) {
      const specs = item.specifications || new Map();
      setTrackingMode(item.trackingMode || 'individual');
      
      // Map deviceTypeRef to deviceType ID if it exists
      let deviceTypeValue = '';
      if (item.deviceTypeRef) {
        deviceTypeValue = typeof item.deviceTypeRef === 'object' 
          ? item.deviceTypeRef._id 
          : item.deviceTypeRef;
      } else if (item.deviceType || item.category) {
        // For backward compatibility: find device type by name
        const categoryName = item.deviceType || item.category;
        const matchedType = deviceTypes.find((dt) =>
          String(dt.name || '').toLowerCase() === String(categoryName).toLowerCase()
        );
        deviceTypeValue = matchedType?._id || '';
      }
      
      setFormData({
        bylineDeviceId: item.bylineDeviceId || '',
        srNo: item.srNo || '',
        deviceType: deviceTypeValue,
        name: item.name || '',
        brand: item.brand || '',
        model: item.model || '',
        serialNumber: item.serialNumber || '',
        type: item.type || '',
        assetStatus: item.assetStatus || 'Available',
        location: item.location || '',
        purchaseDate: item.purchaseDate ? item.purchaseDate.split('T')[0] : '',
        warrantyExpiry: item.warrantyExpiry ? item.warrantyExpiry.split('T')[0] : '',
        warrantyCost: item.warrantyCost || '',
        notes: item.notes || '',
        // Device-specific
        resolution: specs.resolution || specs.get?.('resolution') || '',
        refreshRate: specs.refreshRate || specs.get?.('refreshRate') || '',
        connectionType: specs.connectionType || specs.get?.('connectionType') || '',
        cpuBox: specs.cpuBox || specs.get?.('cpuBox') || '',
        cpuSerialNo: specs.cpuSerialNo || specs.get?.('cpuSerialNo') || '',
        processor: specs.processor || specs.get?.('processor') || '',
        gpu: specs.gpu || specs.get?.('gpu') || '',
        ram: specs.ram || specs.get?.('ram') || '',
        storage: specs.storage || specs.get?.('storage') || '',
        motherboard: specs.motherboard || specs.get?.('motherboard') || '',
        os: specs.os || specs.get?.('os') || '',
        bayCount: specs.bayCount || specs.get?.('bayCount') || '',
      });
    }
  }, [item, deviceTypes]);

  const handleChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      // Find the selected device type to get its name
      const selectedDeviceType = deviceTypes.find(dt => dt._id === formData.deviceType);
      const deviceTypeName = selectedDeviceType?.name || '';
      
      const specifications = {};
      if (nameIncludes(deviceTypeName, 'monitor')) {
        if (formData.resolution) specifications.resolution = formData.resolution;
        if (formData.refreshRate) specifications.refreshRate = formData.refreshRate;
      } else if (nameIncludes(deviceTypeName, 'keyboard', 'mouse')) {
        if (formData.connectionType) specifications.connectionType = formData.connectionType;
      } else if (nameIncludes(deviceTypeName, 'desktop', 'cpu', 'cabinet')) {
        if (formData.cpuBox) specifications.cpuBox = formData.cpuBox;
        if (formData.cpuSerialNo) specifications.cpuSerialNo = formData.cpuSerialNo;
        if (formData.processor) specifications.processor = formData.processor;
        if (formData.gpu) specifications.gpu = formData.gpu;
        if (formData.ram) specifications.ram = formData.ram;
        if (formData.storage) specifications.storage = formData.storage;
        if (formData.motherboard) specifications.motherboard = formData.motherboard;
        if (formData.os) specifications.os = formData.os;
      } else if (nameIncludes(deviceTypeName, 'laptop')) {
        if (formData.processor) specifications.processor = formData.processor;
        if (formData.gpu) specifications.gpu = formData.gpu;
        if (formData.ram) specifications.ram = formData.ram;
        if (formData.storage) specifications.storage = formData.storage;
      } else if (nameIncludes(deviceTypeName, 'server', 'network')) {
        if (formData.bayCount) specifications.bayCount = formData.bayCount;
      }

      const payload = {
        trackingMode: 'individual',
        bylineDeviceId: formData.bylineDeviceId || undefined,
        srNo: formData.srNo ? parseInt(formData.srNo, 10) : undefined,
        deviceType: deviceTypeName,
        deviceTypeRef: formData.deviceType || undefined,
        name: formData.name || deviceTypeName,
        category: deviceTypeName,
        brand: formData.brand,
        model: formData.model,
        serialNumber: formData.serialNumber,
        type: formData.type,
        assetStatus: formData.assetStatus,
        location: formData.location,
        purchaseDate: formData.purchaseDate || undefined,
        warrantyExpiry: formData.warrantyExpiry || undefined,
        warrantyCost: formData.warrantyCost ? parseFloat(formData.warrantyCost) : undefined,
        notes: formData.notes,
        specifications,
        quantity: 1,
      };

      if (isEdit) {
        await inventoryAPI.update(item._id, payload);
      } else {
        await inventoryAPI.create(payload);
      }

      onSuccess?.();
      onClose();
    } catch (err) {
      console.error('Form submit error:', err);
      setError(err.response?.data?.msg || `Failed to ${isEdit ? 'update' : 'create'} asset`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEdit ? 'Edit Asset' : 'Add Asset'}
      size="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Device Type — options come from Settings > Device Types */}
        <div>
          <Select
            label="Device Type"
            required
            value={formData.deviceType}
            onChange={(e) => handleChange('deviceType', e.target.value)}
            disabled={loadingDeviceTypes || fetchError !== null}
            placeholder={
              loadingDeviceTypes
                ? 'Loading device types...'
                : fetchError
                  ? 'Failed to load device types'
                  : deviceTypes.length === 0
                    ? 'No device types in Settings'
                    : 'Select device type'
            }
            options={deviceTypes.map((dt) => ({
              value: dt._id,
              label: `${dt.icon ? `${dt.icon} ` : ''}${dt.name}`,
            }))}
          />
          {fetchError && (
            <div className="mt-2">
              <p className="text-xs text-red-600 mb-2">
                ⚠️ {fetchError}
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={fetchDeviceTypes}
                disabled={loadingDeviceTypes}
              >
                {loadingDeviceTypes ? 'Retrying...' : 'Retry'}
              </Button>
            </div>
          )}
          {!fetchError && deviceTypes.length === 0 && !loadingDeviceTypes && (
            <p className="text-xs text-amber-600 mt-1">
              No device types yet. Add them under Settings → Device Types, then reopen this form.
            </p>
          )}
        </div>

        {/* Base Fields */}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Byline Device ID
            </label>
            <Input
              value={formData.bylineDeviceId}
              onChange={(e) => handleChange('bylineDeviceId', e.target.value)}
              placeholder="Leave blank to auto-generate"
              disabled={isEdit}
            />
            <p className="text-xs text-gray-500 mt-1">
              Auto-generated if left blank
            </p>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Sr. No.
            </label>
            <Input
              type="number"
              value={formData.srNo}
              onChange={(e) => handleChange('srNo', e.target.value)}
              placeholder="Optional"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Make / Brand <span className="text-red-500">*</span>
            </label>
            <Input
              value={formData.brand}
              onChange={(e) => handleChange('brand', e.target.value)}
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Model
            </label>
            <Input
              value={formData.model}
              onChange={(e) => handleChange('model', e.target.value)}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Serial Number
            </label>
            <Input
              value={formData.serialNumber}
              onChange={(e) => handleChange('serialNumber', e.target.value)}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Type
            </label>
            <Input
              value={formData.type}
              onChange={(e) => handleChange('type', e.target.value)}
              placeholder="e.g., 24 inch, Wireless"
            />
          </div>
        </div>

        {/* Device-Specific Fields */}
        {nameIncludes(typeNameOf(deviceTypes, formData.deviceType), 'monitor') && (
          <div className="grid grid-cols-2 gap-4 p-4 bg-blue-50 rounded-lg">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Resolution
              </label>
              <Input
                value={formData.resolution}
                onChange={(e) => handleChange('resolution', e.target.value)}
                placeholder="1920x1080"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Refresh Rate
              </label>
              <Input
                value={formData.refreshRate}
                onChange={(e) => handleChange('refreshRate', e.target.value)}
                placeholder="60Hz"
              />
            </div>
          </div>
        )}

        {nameIncludes(typeNameOf(deviceTypes, formData.deviceType), 'keyboard', 'mouse') && (
          <div className="p-4 bg-blue-50 rounded-lg">
            <Select
              label="Connection Type"
              value={formData.connectionType}
              onChange={(e) => handleChange('connectionType', e.target.value)}
              placeholder="Select type"
              options={[
                { value: 'Wired', label: 'Wired' },
                { value: 'Wireless', label: 'Wireless' },
              ]}
            />
          </div>
        )}

        {nameIncludes(typeNameOf(deviceTypes, formData.deviceType), 'desktop', 'cpu', 'cabinet') && (
          <div className="space-y-4 p-4 bg-blue-50 rounded-lg">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  CPU Box / Cabinet
                </label>
                <Input
                  value={formData.cpuBox}
                  onChange={(e) => handleChange('cpuBox', e.target.value)}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  CPU Serial No.
                </label>
                <Input
                  value={formData.cpuSerialNo}
                  onChange={(e) => handleChange('cpuSerialNo', e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Processor
                </label>
                <Input
                  value={formData.processor}
                  onChange={(e) => handleChange('processor', e.target.value)}
                  placeholder="Intel Core i5-9400F"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  GPU
                </label>
                <Input
                  value={formData.gpu}
                  onChange={(e) => handleChange('gpu', e.target.value)}
                  placeholder="GeForce GTX 1650 4GB"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  RAM
                </label>
                <Input
                  value={formData.ram}
                  onChange={(e) => handleChange('ram', e.target.value)}
                  placeholder="16GB DDR4"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Storage
                </label>
                <Input
                  value={formData.storage}
                  onChange={(e) => handleChange('storage', e.target.value)}
                  placeholder="512GB SSD + 1TB HDD"
                />
              </div>
            </div>
          </div>
        )}

        {nameIncludes(typeNameOf(deviceTypes, formData.deviceType), 'laptop') && (
          <div className="space-y-4 p-4 bg-blue-50 rounded-lg">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Processor
                </label>
                <Input
                  value={formData.processor}
                  onChange={(e) => handleChange('processor', e.target.value)}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  GPU
                </label>
                <Input
                  value={formData.gpu}
                  onChange={(e) => handleChange('gpu', e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  RAM
                </label>
                <Input
                  value={formData.ram}
                  onChange={(e) => handleChange('ram', e.target.value)}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Storage
                </label>
                <Input
                  value={formData.storage}
                  onChange={(e) => handleChange('storage', e.target.value)}
                />
              </div>
            </div>
          </div>
        )}

        {nameIncludes(typeNameOf(deviceTypes, formData.deviceType), 'server', 'network') && (
          <div className="p-4 bg-blue-50 rounded-lg">
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Bay Count
            </label>
            <Input
              type="number"
              value={formData.bayCount}
              onChange={(e) => handleChange('bayCount', e.target.value)}
              placeholder="5"
            />
          </div>
        )}

        {/* Status & Location */}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Status
            </label>
            <Select
              value={formData.assetStatus}
              onChange={(e) => handleChange('assetStatus', e.target.value)}
              placeholder=""
              options={ASSET_STATUSES.map((status) => ({
                value: status,
                label: status,
              }))}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Location
            </label>
            <Input
              value={formData.location}
              onChange={(e) => handleChange('location', e.target.value)}
            />
          </div>
        </div>

        {/* Dates */}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Purchase Date
            </label>
            <Input
              type="date"
              value={formData.purchaseDate}
              onChange={(e) => handleChange('purchaseDate', e.target.value)}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Warranty Expiry
            </label>
            <Input
              type="date"
              value={formData.warrantyExpiry}
              onChange={(e) => handleChange('warrantyExpiry', e.target.value)}
            />
          </div>
        </div>

        {/* Notes */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Notes
          </label>
          <Textarea
            value={formData.notes}
            onChange={(e) => handleChange('notes', e.target.value)}
            rows={3}
          />
        </div>

        {error && (
          <div className="bg-red-50 p-3 rounded-lg flex items-start gap-2">
            <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
            <p className="text-sm text-red-800">{error}</p>
          </div>
        )}

        {/* Actions */}
        <div className="flex justify-end gap-2 pt-4">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={loading}>
            {loading ? <Spinner size="sm" /> : isEdit ? 'Update' : 'Create'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
