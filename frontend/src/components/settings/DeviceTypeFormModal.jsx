import { useState, useEffect } from 'react';
import { Modal, Button, Input, Textarea } from '@/components/ui';

const DeviceTypeFormModal = ({ isOpen, onClose, onSubmit, deviceType, loading }) => {
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    icon: '',
    isActive: true,
    sortOrder: '',
  });
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (deviceType) {
      setFormData({
        name: deviceType.name || '',
        description: deviceType.description || '',
        icon: deviceType.icon || '',
        isActive: deviceType.isActive !== undefined ? deviceType.isActive : true,
        sortOrder: deviceType.sortOrder !== undefined ? deviceType.sortOrder : '',
      });
    } else {
      setFormData({
        name: '',
        description: '',
        icon: '',
        isActive: true,
        sortOrder: '',
      });
    }
    setErrors({});
  }, [deviceType, isOpen]);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
    // Clear error for this field
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: '' }));
    }
  };

  const validate = () => {
    const newErrors = {};
    if (!formData.name.trim()) {
      newErrors.name = 'Name is required';
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!validate()) return;

    const submitData = {
      name: formData.name.trim(),
      description: formData.description.trim(),
      icon: formData.icon.trim(),
      isActive: formData.isActive,
    };

    // Only include sortOrder if it's a valid number
    if (formData.sortOrder !== '' && !isNaN(formData.sortOrder)) {
      submitData.sortOrder = Number(formData.sortOrder);
    }

    onSubmit(submitData);
  };

  const footer = (
    <>
      <Button variant="outline" onClick={onClose} disabled={loading}>
        Cancel
      </Button>
      <Button onClick={handleSubmit} loading={loading}>
        {deviceType ? 'Update' : 'Create'}
      </Button>
    </>
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={deviceType ? 'Edit Device Type' : 'Add Device Type'}
      footer={footer}
      size="md"
      closeOnOverlayClick={!loading}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Name"
          name="name"
          value={formData.name}
          onChange={handleChange}
          error={errors.name}
          required
          placeholder="e.g., Monitor, Keyboard"
          disabled={loading}
        />

        <Textarea
          label="Description"
          name="description"
          value={formData.description}
          onChange={handleChange}
          placeholder="Brief description of this device type"
          rows={3}
          disabled={loading}
        />

        <Input
          label="Icon"
          name="icon"
          value={formData.icon}
          onChange={handleChange}
          placeholder="Emoji or icon name (e.g., 🖥️)"
          disabled={loading}
          helperText="Use an emoji to represent this device type"
        />

        <Input
          label="Sort Order"
          name="sortOrder"
          type="number"
          value={formData.sortOrder}
          onChange={handleChange}
          placeholder="Optional"
          disabled={loading}
          helperText="Controls the display order (optional)"
        />

        <div className="flex items-center gap-2">
          <input
            type="checkbox"
            id="isActive"
            name="isActive"
            checked={formData.isActive}
            onChange={handleChange}
            disabled={loading}
            className="h-4 w-4 rounded border-charcoal-300 text-primary-600 focus:ring-2 focus:ring-primary-500"
          />
          <label htmlFor="isActive" className="text-sm font-medium text-charcoal-700">
            Active
          </label>
        </div>
      </form>
    </Modal>
  );
};

export default DeviceTypeFormModal;
