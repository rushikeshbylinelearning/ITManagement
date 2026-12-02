import { useState, useEffect, useRef } from 'react';
import {
  Modal,
  Button,
  Input,
  Select,
  Textarea,
  Spinner,
} from '@/components/ui';
import {
  AlertCircle,
  Check,
  ImagePlus,
  Laptop,
  Layers,
  Receipt,
  Trash2,
  Upload,
} from 'lucide-react';
import { inventoryAPI, settingsAPI } from '@/services/api';

const ASSET_STATUSES = [
  'Available',
  'Allocated',
  'Under Repair',
  'Damaged',
  'Retired',
];

const UNITS = [
  { value: 'piece', label: 'Pieces' },
  { value: 'meter', label: 'Meters' },
  { value: 'box', label: 'Boxes' },
  { value: 'pack', label: 'Packs' },
  { value: 'set', label: 'Sets' },
  { value: 'kg', label: 'Kilograms' },
  { value: 'liter', label: 'Liters' },
];

const STOCK_TYPE = /wire|cable|cord|adapter|connector|consumable/i;

const emptyForm = {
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
  invoiceNumber: '',
  purchaseDate: '',
  warrantyExpiry: '',
  warrantyCost: '',
  notes: '',
  quantity: '1',
  unit: 'piece',
  minStockLevel: '5',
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
};

const typeNameOf = (deviceTypes, typeId) =>
  deviceTypes.find((dt) => dt._id === typeId)?.name || '';

const nameIncludes = (name, ...parts) => {
  const text = String(name || '').toLowerCase();
  return parts.some((part) => text.includes(part));
};

const specValue = (specs, key) => specs?.[key] || specs?.get?.(key) || '';

const formatFileSize = (bytes) => {
  const value = Number(bytes) || 0;
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / (1024 * 1024)).toFixed(2)} MB`;
};

function FormSection({ title, hint, icon: Icon, children }) {
  return (
    <section className="rounded-xl border border-surface-border bg-white p-5 shadow-xs">
      <div className="mb-4 flex items-start gap-3 border-b border-surface-border/70 pb-3">
        {Icon ? (
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-muted text-charcoal-700">
            <Icon className="h-4 w-4" />
          </div>
        ) : null}
        <div className="min-w-0">
          <h4 className="text-sm font-semibold text-charcoal-900">{title}</h4>
          {hint ? <p className="mt-0.5 text-xs text-charcoal-500">{hint}</p> : null}
        </div>
      </div>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

/**
 * Asset create/edit form.
 * One device gets its own row. Stock items (wire, cable, and similar)
 * are a single row with a unit count.
 */
export function AssetFormModal({ isOpen, onClose, item, onSuccess }) {
  const isEdit = !!item;
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [deviceTypes, setDeviceTypes] = useState([]);
  const [loadingDeviceTypes, setLoadingDeviceTypes] = useState(true);
  const [fetchError, setFetchError] = useState(null);
  const [knownBrands, setKnownBrands] = useState([]);
  const [brandChoice, setBrandChoice] = useState('');
  const [trackingMode, setTrackingMode] = useState('individual');
  const [modeChosen, setModeChosen] = useState(false);
  const [formData, setFormData] = useState(emptyForm);

  // Bill image (GridFS) state
  const [billImage, setBillImage] = useState(null);
  const [billPreviewUrl, setBillPreviewUrl] = useState('');
  const [uploadingBill, setUploadingBill] = useState(false);
  const [billError, setBillError] = useState(null);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef(null);

  const isStock = trackingMode === 'bulk';
  const deviceTypeName = typeNameOf(deviceTypes, formData.deviceType);

  const fetchDeviceTypes = async () => {
    try {
      setLoadingDeviceTypes(true);
      setFetchError(null);
      const response = await settingsAPI.getDeviceTypes();
      setDeviceTypes(response.data.deviceTypes || []);
    } catch (err) {
      const errorMessage =
        err.response?.status === 401
          ? 'Authentication failed. Please log in again.'
          : err.response?.data?.msg
            ? `Failed to load device types: ${err.response.data.msg}`
            : 'Failed to load device types. Check your connection and try again.';
      setFetchError(errorMessage);
    } finally {
      setLoadingDeviceTypes(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return undefined;
    fetchDeviceTypes();
    inventoryAPI
      .getBrands()
      .then((response) => setKnownBrands(response.data?.brands || []))
      .catch(() => setKnownBrands([]));
    return undefined;
  }, [isOpen]);

  useEffect(() => {
    if (!item || deviceTypes.length === 0) return;

    const specs = item.specifications || {};
    setTrackingMode(item.trackingMode === 'individual' ? 'individual' : 'bulk');
    setModeChosen(true);

    let deviceTypeValue = '';
    if (item.deviceTypeRef) {
      deviceTypeValue =
        typeof item.deviceTypeRef === 'object' ? item.deviceTypeRef._id : item.deviceTypeRef;
    } else if (item.deviceType || item.category) {
      const categoryName = item.deviceType || item.category;
      deviceTypeValue =
        deviceTypes.find(
          (dt) => String(dt.name || '').toLowerCase() === String(categoryName).toLowerCase()
        )?._id || '';
    }

    setFormData({
      ...emptyForm,
      bylineDeviceId: item.bylineDeviceId || '',
      srNo: item.srNo || '',
      deviceType: deviceTypeValue,
      name: item.name || '',
      brand: item.brand || '',
      model: item.model || '',
      serialNumber: item.serialNumber || '',
      type: item.type || item.subcategory || '',
      assetStatus: item.assetStatus || 'Available',
      location: item.location || '',
      invoiceNumber: item.invoiceNumber || '',
      purchaseDate: item.purchaseDate ? String(item.purchaseDate).split('T')[0] : '',
      warrantyExpiry: item.warrantyExpiry ? String(item.warrantyExpiry).split('T')[0] : '',
      warrantyCost: item.warrantyCost ?? '',
      notes: item.notes || '',
      quantity: String(item.quantity ?? 1),
      unit: item.unit || 'piece',
      minStockLevel: String(item.minStockLevel ?? 5),
      resolution: specValue(specs, 'resolution'),
      refreshRate: specValue(specs, 'refreshRate'),
      connectionType: specValue(specs, 'connectionType'),
      cpuBox: specValue(specs, 'cpuBox'),
      cpuSerialNo: specValue(specs, 'cpuSerialNo'),
      processor: specValue(specs, 'processor'),
      gpu: specValue(specs, 'gpu'),
      ram: specValue(specs, 'ram'),
      storage: specValue(specs, 'storage'),
      motherboard: specValue(specs, 'motherboard'),
      os: specValue(specs, 'os'),
      bayCount: specValue(specs, 'bayCount'),
    });
    setBrandChoice(item.brand || '');
    setBillImage(item.billImage?.fileId ? item.billImage : null);
  }, [item, deviceTypes]);

  // Load existing GridFS bill image preview when editing
  useEffect(() => {
    const fileId = item?.billImage?.fileId;
    if (!isOpen || !fileId) return undefined;

    let active = true;
    let objectUrl = '';

    inventoryAPI
      .getBillImageBlob(fileId)
      .then((res) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(res.data);
        setBillPreviewUrl(objectUrl);
      })
      .catch(() => {
        if (active) setBillPreviewUrl('');
      });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [isOpen, item?.billImage?.fileId]);

  // Cleanup local preview URL on unmount
  useEffect(() => {
    return () => {
      if (billPreviewUrl && billPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(billPreviewUrl);
      }
    };
  }, [billPreviewUrl]);

  useEffect(() => {
    if (item || modeChosen || !deviceTypeName) return;
    setTrackingMode(STOCK_TYPE.test(deviceTypeName) ? 'bulk' : 'individual');
  }, [deviceTypeName, item, modeChosen]);

  const handleChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const chooseMode = (mode) => {
    setModeChosen(true);
    setTrackingMode(mode);
  };

  const handleBillFile = async (file) => {
    if (!file) return;
    setBillError(null);

    if (!/^image\/(jpeg|jpg|png|webp|gif)$/i.test(file.type)) {
      setBillError('Please upload a JPG, PNG, WEBP, or GIF image.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setBillError('Image must be 5 MB or smaller.');
      return;
    }

    setUploadingBill(true);
    try {
      const response = await inventoryAPI.uploadBillImage(file);
      const uploaded = response.data?.billImage;
      if (!uploaded?.fileId) {
        throw new Error('Upload succeeded without a file ID.');
      }

      // If user already uploaded a temporary file in this session (not the saved item's original), clean it up
      const savedOriginalId = item?.billImage?.fileId ? String(item.billImage.fileId) : null;
      if (billImage?.fileId && String(billImage.fileId) !== savedOriginalId) {
        inventoryAPI.deleteBillImage(billImage.fileId).catch(() => {});
      }

      if (billPreviewUrl && billPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(billPreviewUrl);
      }
      setBillPreviewUrl(URL.createObjectURL(file));
      setBillImage(uploaded);
    } catch (err) {
      setBillError(err.response?.data?.msg || err.message || 'Failed to upload bill image.');
    } finally {
      setUploadingBill(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemoveBillImage = () => {
    const savedOriginalId = item?.billImage?.fileId ? String(item.billImage.fileId) : null;
    if (billImage?.fileId && String(billImage.fileId) !== savedOriginalId) {
      inventoryAPI.deleteBillImage(billImage.fileId).catch(() => {});
    }
    if (billPreviewUrl && billPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(billPreviewUrl);
    }
    setBillPreviewUrl('');
    setBillImage(null);
    setBillError(null);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) handleBillFile(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const categoryName = deviceTypeName || item?.deviceType || item?.category || '';
    if (!categoryName) {
      setError('Choose a device type.');
      return;
    }
    if (!String(formData.brand || '').trim()) {
      setError('Make / Brand is required. Choose an existing brand or add a new one.');
      return;
    }

    const quantity = parseInt(formData.quantity, 10);
    if (isStock && (!Number.isFinite(quantity) || quantity < 0)) {
      setError('Enter how many units are in stock.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const specifications = {};
      if (nameIncludes(categoryName, 'monitor')) {
        if (formData.resolution) specifications.resolution = formData.resolution;
        if (formData.refreshRate) specifications.refreshRate = formData.refreshRate;
      } else if (nameIncludes(categoryName, 'keyboard', 'mouse')) {
        if (formData.connectionType) specifications.connectionType = formData.connectionType;
      } else if (nameIncludes(categoryName, 'desktop', 'cpu', 'cabinet')) {
        if (formData.cpuBox) specifications.cpuBox = formData.cpuBox;
        if (formData.cpuSerialNo) specifications.cpuSerialNo = formData.cpuSerialNo;
        if (formData.processor) specifications.processor = formData.processor;
        if (formData.gpu) specifications.gpu = formData.gpu;
        if (formData.ram) specifications.ram = formData.ram;
        if (formData.storage) specifications.storage = formData.storage;
        if (formData.motherboard) specifications.motherboard = formData.motherboard;
        if (formData.os) specifications.os = formData.os;
      } else if (nameIncludes(categoryName, 'laptop')) {
        if (formData.processor) specifications.processor = formData.processor;
        if (formData.gpu) specifications.gpu = formData.gpu;
        if (formData.ram) specifications.ram = formData.ram;
        if (formData.storage) specifications.storage = formData.storage;
      } else if (nameIncludes(categoryName, 'server', 'network')) {
        if (formData.bayCount) specifications.bayCount = formData.bayCount;
      }

      const payload = {
        trackingMode: isStock ? 'bulk' : 'individual',
        deviceType: categoryName,
        deviceTypeRef: formData.deviceType || undefined,
        name: formData.name.trim() || categoryName,
        category: categoryName,
        brand: formData.brand.trim(),
        model: formData.model,
        type: formData.type,
        subcategory: formData.type.trim() || undefined,
        location: formData.location,
        invoiceNumber: formData.invoiceNumber.trim() || undefined,
        purchaseDate: formData.purchaseDate || undefined,
        warrantyExpiry: formData.warrantyExpiry || undefined,
        warrantyCost: formData.warrantyCost ? parseFloat(formData.warrantyCost) : undefined,
        billImage: billImage || null,
        notes: formData.notes,
        specifications,
        quantity: isStock ? quantity : 1,
        unit: isStock ? formData.unit : 'piece',
      };

      if (isStock) {
        const minStock = parseInt(formData.minStockLevel, 10);
        payload.minStockLevel = Number.isFinite(minStock) && minStock >= 0 ? minStock : 0;
      } else {
        payload.bylineDeviceId = formData.bylineDeviceId || undefined;
        payload.srNo = formData.srNo ? parseInt(formData.srNo, 10) : undefined;
        payload.serialNumber = formData.serialNumber || undefined;
        payload.assetStatus = formData.assetStatus;
      }

      if (isEdit) {
        await inventoryAPI.update(item._id, payload);
      } else {
        await inventoryAPI.create(payload);
      }

      onSuccess?.();
      onClose();
    } catch (err) {
      setError(err.response?.data?.msg || `Failed to ${isEdit ? 'update' : 'create'} asset`);
    } finally {
      setLoading(false);
    }
  };

  const brandOptions = [
    ...Array.from(
      new Set(
        [...knownBrands, ...(formData.brand && brandChoice !== '__new__' ? [formData.brand] : [])].filter(
          Boolean
        )
      )
    )
      .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }))
      .map((brand) => ({ value: brand, label: brand })),
    { value: '__new__', label: 'Add new brand…' },
  ];

  const showMonitor = nameIncludes(deviceTypeName, 'monitor');
  const showPeripheral = nameIncludes(deviceTypeName, 'keyboard', 'mouse');
  const showDesktop = nameIncludes(deviceTypeName, 'desktop', 'cpu', 'cabinet');
  const showLaptop = nameIncludes(deviceTypeName, 'laptop');
  const showServer = nameIncludes(deviceTypeName, 'server', 'network');
  const showSpecs = showMonitor || showPeripheral || showDesktop || showLaptop || showServer;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEdit ? 'Edit Asset' : 'Add New Asset'}
      size="xl"
      footer={
        <>
          <p className="text-xs text-charcoal-500">
            {isStock
              ? 'Saved as a single stock row. Update the unit count anytime instead of adding rows.'
              : 'Saved as an individual asset with its own serial number and Byline ID.'}
          </p>
          <div className="flex items-center gap-2.5">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" form="asset-form" disabled={loading || uploadingBill}>
              {loading ? <Spinner size="sm" /> : isEdit ? 'Save Changes' : 'Add Asset'}
            </Button>
          </div>
        </>
      }
    >
      <form id="asset-form" onSubmit={handleSubmit} className="space-y-5">
        {/* Tracking Mode */}
        <FormSection
          title="Tracking Mode"
          hint={
            isEdit
              ? 'Tracking mode is locked after creation, but you can update all other details.'
              : 'Choose Stock count for cables, wires, and consumables, or One device for serialized hardware.'
          }
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <ModeOption
              active={!isStock}
              disabled={isEdit}
              icon={Laptop}
              title="One device"
              detail="Tracked individually with its own row, serial number, and device ID"
              onClick={() => chooseMode('individual')}
            />
            <ModeOption
              active={isStock}
              disabled={isEdit}
              icon={Layers}
              title="Stock count"
              detail="Tracked by quantity in a single row (ideal for wires, cables, adapters)"
              onClick={() => chooseMode('bulk')}
            />
          </div>
        </FormSection>

        {/* Item Identification */}
        <FormSection title="Item Details" hint="Core classification and brand information.">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Select
                label="Device type"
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
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-danger-600">{fetchError}</p>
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
                <p className="mt-1.5 text-xs text-warning-700">
                  No device types yet. Add them under Settings, then reopen this form.
                </p>
              )}
            </div>

            <Input
              label="Name"
              value={formData.name}
              onChange={(e) => handleChange('name', e.target.value)}
              placeholder={deviceTypeName || 'e.g. Cat6 Ethernet Cable, 2m'}
              helperText="Leave blank to use the device type."
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Select
              label="Brand"
              required
              value={brandChoice}
              onChange={(e) => {
                const value = e.target.value;
                setBrandChoice(value);
                handleChange('brand', value === '__new__' ? '' : value);
              }}
              placeholder="Select a brand"
              options={brandOptions}
            />

            {brandChoice === '__new__' ? (
              <Input
                label="New brand"
                required
                value={formData.brand}
                onChange={(e) => handleChange('brand', e.target.value)}
                placeholder="e.g. Dell, Belkin"
              />
            ) : (
              <Input
                label="Model"
                value={formData.model}
                onChange={(e) => handleChange('model', e.target.value)}
                placeholder="Optional"
              />
            )}

            <Input
              label="Variant"
              value={formData.type}
              onChange={(e) => handleChange('type', e.target.value)}
              placeholder="e.g. 2m, 24 inch"
            />
          </div>

          {brandChoice === '__new__' && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="Model"
                value={formData.model}
                onChange={(e) => handleChange('model', e.target.value)}
                placeholder="Optional"
              />
            </div>
          )}
        </FormSection>

        {/* Stock or Individual Device */}
        {isStock ? (
          <FormSection
            title="Units in Stock"
            hint="Manage the total stock count on this single row."
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Input
                label="Quantity"
                type="number"
                required
                min="0"
                step="1"
                value={formData.quantity}
                onChange={(e) => handleChange('quantity', e.target.value)}
                placeholder="0"
              />
              <Select
                label="Unit"
                required
                placeholder=""
                value={formData.unit}
                onChange={(e) => handleChange('unit', e.target.value)}
                options={UNITS}
              />
              <Input
                label="Low-stock alert"
                type="number"
                min="0"
                step="1"
                value={formData.minStockLevel}
                onChange={(e) => handleChange('minStockLevel', e.target.value)}
                helperText="Warn at or below this count."
              />
            </div>
            <Input
              label="Storage location"
              value={formData.location}
              onChange={(e) => handleChange('location', e.target.value)}
              placeholder="Store, shelf, rack, or room"
            />
          </FormSection>
        ) : (
          <FormSection
            title="Device Identification & Placement"
            hint="Identifiers, status, and physical location for this device."
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Input
                label="Serial number"
                value={formData.serialNumber}
                onChange={(e) => handleChange('serialNumber', e.target.value)}
                placeholder="Optional"
              />
              <Select
                label="Status"
                placeholder=""
                value={formData.assetStatus}
                onChange={(e) => handleChange('assetStatus', e.target.value)}
                options={ASSET_STATUSES.map((status) => ({ value: status, label: status }))}
              />
              <Input
                label="Sr. no."
                type="number"
                value={formData.srNo}
                onChange={(e) => handleChange('srNo', e.target.value)}
                placeholder="Optional"
              />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="Byline device ID"
                value={formData.bylineDeviceId}
                onChange={(e) => handleChange('bylineDeviceId', e.target.value)}
                placeholder="Leave blank to auto-generate"
                disabled={isEdit}
                helperText={
                  isEdit
                    ? 'Assigned when the asset was created.'
                    : 'Auto-generated if left blank.'
                }
              />
              <Input
                label="Location"
                value={formData.location}
                onChange={(e) => handleChange('location', e.target.value)}
                placeholder="Desk, room, or store"
              />
            </div>
          </FormSection>
        )}

        {/* Dynamic Specs */}
        {showSpecs && (
          <FormSection title="Technical Specifications">
            {showMonitor && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="Resolution"
                  value={formData.resolution}
                  onChange={(e) => handleChange('resolution', e.target.value)}
                  placeholder="1920x1080"
                />
                <Input
                  label="Refresh rate"
                  value={formData.refreshRate}
                  onChange={(e) => handleChange('refreshRate', e.target.value)}
                  placeholder="60Hz"
                />
              </div>
            )}
            {showPeripheral && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Select
                  label="Connection"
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
            {showDesktop && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Input
                  label="CPU box / cabinet"
                  value={formData.cpuBox}
                  onChange={(e) => handleChange('cpuBox', e.target.value)}
                />
                <Input
                  label="CPU serial no."
                  value={formData.cpuSerialNo}
                  onChange={(e) => handleChange('cpuSerialNo', e.target.value)}
                />
                <Input
                  label="Processor"
                  value={formData.processor}
                  onChange={(e) => handleChange('processor', e.target.value)}
                  placeholder="Intel Core i5"
                />
                <Input
                  label="GPU"
                  value={formData.gpu}
                  onChange={(e) => handleChange('gpu', e.target.value)}
                />
                <Input
                  label="RAM"
                  value={formData.ram}
                  onChange={(e) => handleChange('ram', e.target.value)}
                  placeholder="16GB"
                />
                <Input
                  label="Storage"
                  value={formData.storage}
                  onChange={(e) => handleChange('storage', e.target.value)}
                />
                <Input
                  label="Motherboard"
                  value={formData.motherboard}
                  onChange={(e) => handleChange('motherboard', e.target.value)}
                />
                <Input
                  label="OS"
                  value={formData.os}
                  onChange={(e) => handleChange('os', e.target.value)}
                />
              </div>
            )}
            {showLaptop && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Input
                  label="Processor"
                  value={formData.processor}
                  onChange={(e) => handleChange('processor', e.target.value)}
                />
                <Input
                  label="GPU"
                  value={formData.gpu}
                  onChange={(e) => handleChange('gpu', e.target.value)}
                />
                <Input
                  label="RAM"
                  value={formData.ram}
                  onChange={(e) => handleChange('ram', e.target.value)}
                />
                <Input
                  label="Storage"
                  value={formData.storage}
                  onChange={(e) => handleChange('storage', e.target.value)}
                />
              </div>
            )}
            {showServer && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="Bay count"
                  type="number"
                  value={formData.bayCount}
                  onChange={(e) => handleChange('bayCount', e.target.value)}
                  placeholder="5"
                />
              </div>
            )}
          </FormSection>
        )}

        {/* Bill, Purchase & Warranty */}
        <FormSection
          title="Bill, Purchase & Warranty"
          hint="Attach the bill or invoice image (stored in GridFS) along with purchase and warranty dates."
          icon={Receipt}
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Input
              label="Bill / Invoice no."
              value={formData.invoiceNumber}
              onChange={(e) => handleChange('invoiceNumber', e.target.value)}
              placeholder="e.g. INV-2026-0142"
            />
            <Input
              label="Purchase date"
              type="date"
              value={formData.purchaseDate}
              onChange={(e) => handleChange('purchaseDate', e.target.value)}
            />
            <Input
              label="Warranty expiry"
              type="date"
              value={formData.warrantyExpiry}
              onChange={(e) => handleChange('warrantyExpiry', e.target.value)}
            />
            <Input
              label="Warranty / Bill cost"
              type="number"
              min="0"
              step="0.01"
              value={formData.warrantyCost}
              onChange={(e) => handleChange('warrantyCost', e.target.value)}
              placeholder="Optional"
            />
          </div>

          {/* Bill Image Upload (GridFS) */}
          <div>
            <label className="label">Bill / Invoice Image</label>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="hidden"
              onChange={(e) => handleBillFile(e.target.files?.[0])}
            />

            {billImage ? (
              <div className="flex flex-col gap-4 rounded-xl border border-surface-border bg-surface-raised p-4 sm:flex-row sm:items-center">
                <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-surface-border bg-white">
                  {billPreviewUrl ? (
                    <img
                      src={billPreviewUrl}
                      alt={billImage.filename || 'Bill preview'}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <ImagePlus className="h-6 w-6 text-charcoal-400" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-charcoal-900">
                    {billImage.filename || 'Uploaded bill image'}
                  </p>
                  <p className="mt-0.5 text-xs text-charcoal-500">
                    {billImage.size ? formatFileSize(billImage.size) : 'Stored in GridFS'}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={uploadingBill}
                      leftIcon={<Upload className="h-3.5 w-3.5" />}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      {uploadingBill ? 'Uploading...' : 'Replace'}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={uploadingBill}
                      leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                      onClick={handleRemoveBillImage}
                    >
                      Remove
                    </Button>
                  </div>
                </div>
              </div>
            ) : (
              <div
                role="button"
                tabIndex={0}
                onClick={() => !uploadingBill && fileInputRef.current?.click()}
                onKeyDown={(e) => {
                  if ((e.key === 'Enter' || e.key === ' ') && !uploadingBill) {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={handleDrop}
                className={[
                  'flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-6 text-center transition-colors',
                  dragActive
                    ? 'border-charcoal-700 bg-surface-muted/70'
                    : 'border-surface-border bg-surface-raised/60 hover:border-charcoal-400 hover:bg-surface-muted/40',
                  uploadingBill ? 'pointer-events-none opacity-70' : '',
                ].join(' ')}
              >
                {uploadingBill ? (
                  <div className="flex items-center gap-2 text-sm text-charcoal-600">
                    <Spinner size="sm" />
                    <span>Uploading bill image...</span>
                  </div>
                ) : (
                  <>
                    <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-white text-charcoal-600 shadow-xs">
                      <ImagePlus className="h-5 w-5" />
                    </div>
                    <p className="text-sm font-medium text-charcoal-800">
                      Click to upload or drag and drop bill image
                    </p>
                    <p className="mt-1 text-xs text-charcoal-500">
                      JPG, PNG, WEBP, or GIF up to 5 MB
                    </p>
                  </>
                )}
              </div>
            )}

            {billError && (
              <p className="mt-1.5 text-xs text-danger-600">{billError}</p>
            )}
          </div>

          <Textarea
            label="Notes"
            value={formData.notes}
            onChange={(e) => handleChange('notes', e.target.value)}
            rows={2}
            placeholder="Optional remarks about the purchase, vendor, or condition"
          />
        </FormSection>

        {error && (
          <div className="flex items-start gap-2.5 rounded-xl border border-danger-200 bg-danger-50 p-3.5">
            <AlertCircle className="mt-0.5 h-5 w-5 flex-shrink-0 text-danger-600" />
            <p className="text-sm text-danger-800">{error}</p>
          </div>
        )}
      </form>
    </Modal>
  );
}

function ModeOption({ active, disabled, icon: Icon, title, detail, onClick }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={[
        'relative flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all',
        active
          ? 'border-charcoal-800 bg-surface-muted/70 text-charcoal-900 ring-1 ring-charcoal-800'
          : 'border-surface-border bg-surface-raised/50 text-charcoal-700 hover:border-charcoal-300 hover:bg-surface-muted/40',
        disabled && !active ? 'cursor-default opacity-55' : '',
        disabled && active ? 'cursor-default' : '',
      ].join(' ')}
    >
      {Icon ? (
        <div
          className={[
            'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg',
            active ? 'bg-charcoal-800 text-white' : 'bg-white text-charcoal-600 border border-surface-border',
          ].join(' ')}
        >
          <Icon className="h-4 w-4" />
        </div>
      ) : null}
      <div className="min-w-0 flex-1 pr-5">
        <span className="block text-sm font-semibold">{title}</span>
        <span className="mt-0.5 block text-xs leading-relaxed text-charcoal-500">{detail}</span>
      </div>
      {active ? (
        <span className="absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-full bg-charcoal-800 text-white">
          <Check className="h-3 w-3" />
        </span>
      ) : null}
    </button>
  );
}
