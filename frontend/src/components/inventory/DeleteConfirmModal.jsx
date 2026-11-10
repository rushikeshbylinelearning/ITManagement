import { useState } from 'react';
import { Modal, Button, Input, Textarea, Spinner } from '@/components/ui';
import { AlertCircle, Trash2 } from 'lucide-react';

/**
 * Delete Confirmation Modal with safe delete logic
 */
export function DeleteConfirmModal({
  isOpen,
  onClose,
  item,
  onConfirm,
  hasHistory = false,
}) {
  const [loading, setLoading] = useState(false);
  const [confirmation, setConfirmation] = useState('');
  const [retiredReason, setRetiredReason] = useState('');
  const [error, setError] = useState(null);

  const handleConfirm = async () => {
    // Validation
    if (!hasHistory && confirmation !== item?.name) {
      setError(`Please type "${item?.name}" to confirm`);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      await onConfirm(item._id, { retiredReason });
      onClose();
    } catch (err) {
      console.error('Delete error:', err);
      setError(err.response?.data?.msg || 'Failed to delete item');
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setConfirmation('');
    setRetiredReason('');
    setError(null);
    onClose();
  };

  if (!item) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={hasHistory ? 'Retire Asset' : 'Delete Asset'}
      size="md"
    >
      <div className="space-y-4">
        {hasHistory ? (
          <>
            <div className="bg-amber-50 p-4 rounded-lg flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
              <div className="text-sm text-amber-800">
                <p className="font-medium mb-1">This asset has allocation history</p>
                <p>
                  It will be marked as retired instead of being permanently deleted.
                  Allocation records will be preserved for audit purposes.
                </p>
              </div>
            </div>

            <div>
              <h4 className="text-sm font-medium text-gray-900 mb-2">
                Asset to retire:
              </h4>
              <div className="bg-gray-50 p-3 rounded">
                <p className="font-medium text-gray-900">
                  {item.bylineDeviceId || item.itemCode}
                </p>
                <p className="text-sm text-gray-600">
                  {item.name} - {item.brand} {item.model}
                </p>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Reason for retirement (optional)
              </label>
              <Textarea
                value={retiredReason}
                onChange={(e) => setRetiredReason(e.target.value)}
                rows={3}
                placeholder="e.g., End of life, Damaged beyond repair"
              />
            </div>
          </>
        ) : (
          <>
            <div className="bg-red-50 p-4 rounded-lg flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
              <div className="text-sm text-red-800">
                <p className="font-medium mb-1">Permanent deletion</p>
                <p>
                  This asset has no allocation history and will be permanently deleted.
                  This action cannot be undone.
                </p>
              </div>
            </div>

            <div>
              <h4 className="text-sm font-medium text-gray-900 mb-2">
                Asset to delete:
              </h4>
              <div className="bg-gray-50 p-3 rounded">
                <p className="font-medium text-gray-900">
                  {item.bylineDeviceId || item.itemCode}
                </p>
                <p className="text-sm text-gray-600">
                  {item.name} - {item.brand} {item.model}
                </p>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Type the asset name to confirm: <strong>{item.name}</strong>
              </label>
              <Input
                value={confirmation}
                onChange={(e) => {
                  setConfirmation(e.target.value);
                  setError(null);
                }}
                placeholder={item.name}
              />
            </div>
          </>
        )}

        {error && (
          <div className="bg-red-50 p-3 rounded-lg flex items-start gap-2">
            <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
            <p className="text-sm text-red-800">{error}</p>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-4">
          <Button variant="outline" onClick={handleClose} disabled={loading}>
            Cancel
          </Button>
          <Button
            variant="danger"
            onClick={handleConfirm}
            disabled={loading || (!hasHistory && confirmation !== item.name)}
            icon={loading ? <Spinner size="sm" /> : <Trash2 className="w-4 h-4" />}
          >
            {hasHistory ? 'Retire Asset' : 'Delete Permanently'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
