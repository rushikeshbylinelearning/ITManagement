import { Modal, Button } from '@/components/ui';

const DeleteDeviceTypeModal = ({ isOpen, onClose, onConfirm, deviceType, loading }) => {
  const handleConfirm = () => {
    onConfirm(deviceType._id || deviceType.id);
  };

  const footer = (
    <>
      <Button variant="outline" onClick={onClose} disabled={loading}>
        Cancel
      </Button>
      <Button variant="danger" onClick={handleConfirm} loading={loading}>
        Delete
      </Button>
    </>
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Delete Device Type"
      footer={footer}
      size="sm"
      closeOnOverlayClick={!loading}
    >
      <div className="space-y-3">
        <p className="text-sm text-charcoal-600">
          Are you sure you want to delete <strong>{deviceType?.name}</strong>?
        </p>
        <p className="text-sm text-charcoal-500">
          If assets are currently using this device type, it will be deactivated instead of deleted.
          Otherwise, it will be permanently removed.
        </p>
      </div>
    </Modal>
  );
};

export default DeleteDeviceTypeModal;
