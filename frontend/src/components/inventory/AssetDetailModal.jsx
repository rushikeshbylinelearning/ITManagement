import { useState } from 'react';
import { Modal, Button, Badge, Spinner } from '@/components/ui';
import { Edit, Download, QrCode, AlertCircle } from 'lucide-react';
import { inventoryAPI } from '@/services/api';

/**
 * Asset Detail View Modal
 */
export function AssetDetailModal({ isOpen, onClose, item, onEdit, onRefresh }) {
  const [generatingQR, setGeneratingQR] = useState(false);
  const [error, setError] = useState(null);

  if (!item) return null;

  const specs = item.specifications || new Map();
  const getSpec = (key) => specs[key] || specs.get?.(key) || '';

  const handleGenerateQR = async () => {
    setGeneratingQR(true);
    setError(null);

    try {
      await inventoryAPI.generateQR(item._id);
      onRefresh?.();
    } catch (err) {
      console.error('QR generation error:', err);
      setError(err.response?.data?.msg || 'Failed to generate QR code');
    } finally {
      setGeneratingQR(false);
    }
  };

  const handleDownloadQR = () => {
    if (!item.qrCode) return;
    
    const backendURL = import.meta.env.DEV
      ? 'http://localhost:5001'
      : 'https://itmanagement.bylinelms.com';
    
    const url = `${backendURL}${item.qrCode}`;
    const a = document.createElement('a');
    a.href = url;
    a.download = `QR-${item.bylineDeviceId || item.itemCode}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const getStatusVariant = (status) => {
    const map = {
      Available: 'success',
      Allocated: 'info',
      'Under Repair': 'warning',
      Damaged: 'danger',
      Retired: 'default',
    };
    return map[status] || 'default';
  };

  const backendURL = import.meta.env.DEV
    ? 'http://localhost:5001'
    : 'https://itmanagement.bylinelms.com';

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Asset Details" size="xl">
      {/* Header Section */}
      <div className="mb-6">
        <h3 className="text-2xl font-bold text-gray-900 mb-2">
          {item.bylineDeviceId || item.itemCode}
        </h3>
        <div className="flex items-center gap-2">
          <Badge>{item.deviceType || item.category}</Badge>
          {item.assetStatus && (
            <Badge variant={getStatusVariant(item.assetStatus)}>
              {item.assetStatus}
            </Badge>
          )}
        </div>
        <div className="border-t border-gray-200 mt-4"></div>
      </div>

      {/* Three-section card layout */}
      <div className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-4">
        {/* Left Column - Identity & Location + Specifications */}
        <div className="space-y-4">
          {/* Identity & Location Card */}
          <div className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-4">
              Identity & Location
            </h4>
            <div className="grid grid-cols-2 gap-x-4 gap-y-3">
              {item.srNo && (
                <>
                  <span className="text-sm text-gray-500">Sr. No.</span>
                  <span className="text-sm font-medium text-gray-900">{item.srNo}</span>
                </>
              )}
              {item.brand && (
                <>
                  <span className="text-sm text-gray-500">Make</span>
                  <span className="text-sm font-medium text-gray-900">{item.brand}</span>
                </>
              )}
              {item.model && (
                <>
                  <span className="text-sm text-gray-500">Model</span>
                  <span className="text-sm font-medium text-gray-900">{item.model}</span>
                </>
              )}
              {item.serialNumber && (
                <>
                  <span className="text-sm text-gray-500">Serial No.</span>
                  <span className="text-sm font-medium text-gray-900">{item.serialNumber}</span>
                </>
              )}
              {item.type && (
                <>
                  <span className="text-sm text-gray-500">Type</span>
                  <span className="text-sm font-medium text-gray-900">{item.type}</span>
                </>
              )}
              {item.location && (
                <>
                  <span className="text-sm text-gray-500">Location</span>
                  <span className="text-sm font-medium text-gray-900">{item.location}</span>
                </>
              )}
              {item.purchaseDate && (
                <>
                  <span className="text-sm text-gray-500">Purchase Date</span>
                  <span className="text-sm font-medium text-gray-900">
                    {new Date(item.purchaseDate).toLocaleDateString()}
                  </span>
                </>
              )}
              {item.warrantyExpiry && (
                <>
                  <span className="text-sm text-gray-500">Warranty Expiry</span>
                  <span className="text-sm font-medium text-gray-900">
                    {new Date(item.warrantyExpiry).toLocaleDateString()}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Specifications Card */}
          {(specs.size > 0 || Object.keys(specs).length > 0) && (
            <div className="rounded-xl border border-gray-100 bg-blue-50/40 p-5 shadow-sm">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-4">
                Specifications
              </h4>
              <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                {getSpec('resolution') && (
                  <>
                    <span className="text-sm text-gray-500">Resolution</span>
                    <span className="text-sm font-medium text-gray-900">{getSpec('resolution')}</span>
                  </>
                )}
                {getSpec('refreshRate') && (
                  <>
                    <span className="text-sm text-gray-500">Refresh Rate</span>
                    <span className="text-sm font-medium text-gray-900">{getSpec('refreshRate')}</span>
                  </>
                )}
                {getSpec('connectionType') && (
                  <>
                    <span className="text-sm text-gray-500">Connection</span>
                    <span className="text-sm font-medium text-gray-900">{getSpec('connectionType')}</span>
                  </>
                )}
                {getSpec('processor') && (
                  <>
                    <span className="text-sm text-gray-500">Processor</span>
                    <span className="text-sm font-medium text-gray-900">{getSpec('processor')}</span>
                  </>
                )}
                {getSpec('gpu') && (
                  <>
                    <span className="text-sm text-gray-500">GPU</span>
                    <span className="text-sm font-medium text-gray-900">{getSpec('gpu')}</span>
                  </>
                )}
                {getSpec('ram') && (
                  <>
                    <span className="text-sm text-gray-500">RAM</span>
                    <span className="text-sm font-medium text-gray-900">{getSpec('ram')}</span>
                  </>
                )}
                {getSpec('storage') && (
                  <>
                    <span className="text-sm text-gray-500">Storage</span>
                    <span className="text-sm font-medium text-gray-900">{getSpec('storage')}</span>
                  </>
                )}
                {getSpec('cpuBox') && (
                  <>
                    <span className="text-sm text-gray-500">CPU Box</span>
                    <span className="text-sm font-medium text-gray-900">{getSpec('cpuBox')}</span>
                  </>
                )}
                {getSpec('bayCount') && (
                  <>
                    <span className="text-sm text-gray-500">Bay Count</span>
                    <span className="text-sm font-medium text-gray-900">{getSpec('bayCount')}</span>
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Right Column - QR Code Card */}
        <div className="w-full md:w-64">
          <div className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-4">
              QR Code
            </h4>
            {item.qrCode ? (
              <div className="space-y-3">
                <div className="flex justify-center">
                  <img
                    src={`${backendURL}${item.qrCode}`}
                    alt="QR Code"
                    className="w-48 h-48 border border-gray-200 rounded"
                  />
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleDownloadQR}
                    icon={<Download className="w-4 h-4" />}
                    className="flex-1"
                  >
                    Download
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleGenerateQR}
                    disabled={generatingQR}
                    icon={generatingQR ? <Spinner size="sm" /> : <QrCode className="w-4 h-4" />}
                    className="flex-1"
                  >
                    Regenerate
                  </Button>
                </div>
              </div>
            ) : (
              <div className="text-center py-4">
                <p className="text-sm text-gray-500 mb-3">No QR code generated</p>
                <Button
                  size="sm"
                  onClick={handleGenerateQR}
                  disabled={generatingQR || !item.bylineDeviceId}
                  icon={generatingQR ? <Spinner size="sm" /> : <QrCode className="w-4 h-4" />}
                >
                  Generate
                </Button>
                {!item.bylineDeviceId && (
                  <p className="text-xs text-gray-500 mt-2">
                    Requires Byline Device ID
                  </p>
                )}
              </div>
            )}
            {error && (
              <div className="bg-red-50 p-3 rounded-lg flex items-start gap-2 mt-3">
                <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                <p className="text-sm text-red-800">{error}</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Notes Section - Full Width */}
      {item.notes && (
        <div className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm mt-4">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-3">
            Notes
          </h4>
          <p className="text-sm text-gray-900">{item.notes}</p>
        </div>
      )}

      {/* Footer Actions */}
      <div className="flex justify-end gap-2 pt-6 border-t mt-6">
        <Button variant="outline" onClick={onClose}>
          Close
        </Button>
        {onEdit && (
          <Button
            onClick={() => {
              onClose();
              onEdit(item);
            }}
            icon={<Edit className="w-4 h-4" />}
          >
            Edit Asset
          </Button>
        )}
      </div>
    </Modal>
  );
}
