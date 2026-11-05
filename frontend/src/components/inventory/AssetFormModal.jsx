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

/**
 * Asset Create/Edit Form Modal
 */
export function AssetFormModal({ isOpen, onClose, item, onSuccess }) {
  const isEdit = !!item;
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [deviceTypes, setDeviceTypes] = useState([]);
  const [loadingDeviceTypes, setLoadingDeviceTypes] = useState(true);
  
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

  // Fetch device types on mount
  useEffect(() => {
    const fetchDeviceTypes = async () => {
      try {
        setLoadingDeviceTypes(true);
        const response = await settingsAPI.getDeviceTypes();
        setDeviceTypes(response.data.deviceTypes || []);
      } catch (err) {
        console.error('Failed to fetch device types:', err);
        setError('Failed to load device types');
      } finally {
        setLoadingDeviceTypes(false);
      }
    };
    
    fetchDeviceTypes();
  }, []);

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
        const matchedType = deviceTypes.find(dt => 
          dt.name.toLowerCase() === categoryName.toLowerCase()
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
      const deviceTypeName = selectedDeviceType?.name || formData.deviceType;
      
      // Build specifications object based on device type name
      const specifications = {};
      if (deviceTypeName === 'Monitor') {
        if (formData.resolution) specifications.resolution = formData.resolution;
        if (formData.refreshRate) specifications.refreshRate = formData.refreshRate;
      } else if (deviceTypeName === 'Keyboard' || deviceTypeName === 'Mouse') {
        if (formData.connectionType) specifications.connectionType = formData.connectionType;
      } else if (deviceTypeName === 'CPU') {
        if (formData.cpuBox) specifications.cpuBox = formData.cpuBox;
        if (formData.cpuSerialNo) specifications.cpuSerialNo = formData.cpuSerialNo;
        if (formData.processor) specifications.processor = formData.processor;
        if (formData.gpu) specifications.gpu = formData.gpu;
        if (formData.ram) specifications.ram = formData.ram;
        if (formData.storage) specifications.storage = formData.storage;
        if (formData.motherboard) specifications.motherboard = formData.motherboard;
        if (formData.os) specifications.os = formData.os;
      } else if (deviceTypeName === 'Laptop') {
        if (formData.processor) specifications.processor = formData.processor;
        if (formData.gpu) specifications.gpu = formData.gpu;
        if (formData.ram) specifications.ram = formData.ram;
        if (formData.storage) specifications.storage = formData.storage;
      } else if (deviceTypeName === 'NAS') {
        if (formData.bayCount) specifications.bayCount = formData.bayCount;
      }

      const payload = {
        trackingMode: 'individual',
        bylineDeviceId: formData.bylineDeviceId || undefined,
        srNo: formData.srNo ? parseInt(formData.srNo, 10) : undefined,
        deviceType: formData.deviceType, // ObjectId for new device type system
        name: formData.name || deviceTypeName,
        category: deviceTypeName, // For backward compatibility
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
        {/* Device Type */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Device Type <span className="text-red-500">*</span>
          </label>
          <Select
            value={formData.deviceType}
            onChange={(e) => handleChange('deviceType', e.target.value)}
            required
            disabled={loadingDeviceTypes}
          >
            <option value="">
              {loadingDeviceTypes ? 'Loading...' : 'Select device type'}
            </option>
            {deviceTypes.map((dt) => (
              <option key={dt._id} value={dt._id}>
                {dt.icon} {dt.name}
              </option>
            ))}
          </Select>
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
        {formData.deviceType === 'Monitor' && (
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

        {(formData.deviceType === 'Keyboard' || formData.deviceType === 'Mouse') && (
          <div className="p-4 bg-blue-50 rounded-lg">
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Connection Type
            </label>
            <Select
              value={formData.connectionType}
              onChange={(e) => handleChange('connectionType', e.target.value)}
            >
              <option value="">Select type</option>
              <option value="Wired">Wired</option>
              <option value="Wireless">Wireless</option>
            </Select>
          </div>
        )}

        {formData.deviceType === 'CPU' && (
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

        {formData.deviceType === 'Laptop' && (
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

        {formData.deviceType === 'NAS' && (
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
            >
              {ASSET_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </Select>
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
