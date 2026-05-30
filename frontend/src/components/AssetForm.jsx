import React, { useState, useEffect } from 'react';
import Modal from '@/components/ui/Modal';
import api from '@/services/api';

const fieldClass =
  'mt-2 w-full rounded border border-gray-300 px-3 py-2 text-sm focus:border-[#D32F2F] focus:outline-none focus:ring-1 focus:ring-[#D32F2F]';

const AssetForm = ({ open, handleClose, asset, onSave }) => {
  const [formData, setFormData] = useState({
    assetName: '',
    assetType: '',
    serialNumber: '',
    status: 'in-stock',
  });

  useEffect(() => {
    if (asset) {
      setFormData({
        assetName: asset.assetName || '',
        assetType: asset.assetType || '',
        serialNumber: asset.serialNumber || '',
        status: asset.status || 'in-stock',
      });
    } else {
      setFormData({ assetName: '', assetType: '', serialNumber: '', status: 'in-stock' });
    }
  }, [asset, open]);

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async () => {
    try {
      if (asset && asset._id) {
        await api.put(`/assets/${asset._id}`, formData);
      } else {
        await api.post('/assets', formData);
      }
      onSave();
      handleClose();
    } catch (error) {
      console.error('Failed to save asset:', error);
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={asset ? 'Edit Asset' : 'Add New Asset'}
      footer={
        <>
          <button
            type="button"
            onClick={handleClose}
            className="rounded border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            className="rounded bg-[#D32F2F] px-4 py-2 text-sm font-medium text-white hover:bg-[#B71C1C]"
          >
            Save
          </button>
        </>
      }
    >
      <div className="space-y-1">
        <label className="block text-sm font-medium text-gray-700" htmlFor="assetName">
          Asset Name
        </label>
        <input
          id="assetName"
          autoFocus
          name="assetName"
          type="text"
          required
          className={fieldClass}
          value={formData.assetName}
          onChange={handleChange}
        />
        <label className="mt-3 block text-sm font-medium text-gray-700" htmlFor="assetType">
          Asset Type
        </label>
        <input
          id="assetType"
          name="assetType"
          type="text"
          required
          className={fieldClass}
          value={formData.assetType}
          onChange={handleChange}
        />
        <label className="mt-3 block text-sm font-medium text-gray-700" htmlFor="serialNumber">
          Serial Number
        </label>
        <input
          id="serialNumber"
          name="serialNumber"
          type="text"
          required
          className={fieldClass}
          value={formData.serialNumber}
          onChange={handleChange}
        />
        <label className="mt-3 block text-sm font-medium text-gray-700" htmlFor="status">
          Status
        </label>
        <select
          id="status"
          name="status"
          className={fieldClass}
          value={formData.status}
          onChange={handleChange}
        >
          <option value="in-stock">In Stock</option>
          <option value="in-use">In Use</option>
          <option value="under-repair">Under Repair</option>
          <option value="retired">Retired</option>
        </select>
      </div>
    </Modal>
  );
};

export default AssetForm;
