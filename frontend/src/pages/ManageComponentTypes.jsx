import React, { useState, useEffect } from 'react';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import api from '@/services/api';
import PageLayout from '@/components/PageLayout';
import Modal from '@/components/ui/Modal';
import Toast from '@/components/ui/Toast';
import Spinner from '@/components/ui/Spinner';
import '../styles/InventoryPage.css';

const fieldClass =
  'mt-2 w-full rounded border border-gray-300 px-3 py-2 text-sm focus:border-[#D32F2F] focus:outline-none focus:ring-1 focus:ring-[#D32F2F]';

const ManageComponentTypes = () => {
  const [types, setTypes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [currentType, setCurrentType] = useState({ name: '', description: '' });
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' });

  const fetchTypes = async () => {
    setLoading(true);
    try {
      const response = await api.get('/component-types');
      setTypes(response.data);
    } catch {
      setSnackbar({ open: true, message: 'Failed to fetch component types.', severity: 'error' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTypes();
  }, []);

  const handleOpenDialog = (type = null) => {
    setIsEditMode(!!type);
    setCurrentType(type ? { ...type } : { name: '', description: '' });
    setDialogOpen(true);
  };

  const handleCloseDialog = () => {
    setDialogOpen(false);
    setCurrentType({ name: '', description: '' });
  };

  const handleSave = async () => {
    if (!currentType.name.trim()) {
      setSnackbar({ open: true, message: 'Component name is required.', severity: 'warning' });
      return;
    }

    try {
      if (isEditMode) {
        await api.put(`/component-types/${currentType._id}`, currentType);
        setSnackbar({ open: true, message: 'Component type updated successfully!', severity: 'success' });
      } else {
        await api.post('/component-types', currentType);
        setSnackbar({ open: true, message: 'Component type added successfully!', severity: 'success' });
      }
      fetchTypes();
      handleCloseDialog();
    } catch (err) {
      setSnackbar({
        open: true,
        message: `Error: ${err.response?.data?.msg || 'Operation failed.'}`,
        severity: 'error',
      });
    }
  };

  const handleDelete = async (type) => {
    if (window.confirm(`Are you sure you want to delete '${type.name}'? This action cannot be undone.`)) {
      try {
        await api.delete(`/component-types/${type._id}`);
        setSnackbar({ open: true, message: 'Component type deleted.', severity: 'info' });
        fetchTypes();
      } catch (err) {
        setSnackbar({
          open: true,
          message: `Error: ${err.response?.data?.msg || 'Could not delete component type.'}`,
          severity: 'error',
        });
      }
    }
  };

  return (
    <PageLayout>
      <div className="inventory-page-container">
        <div className="inventory-content-wrapper">
          <header className="inventory-list-header">
            <h1 className="inventory-list-title">Manage Component Types</h1>
            <button type="button" className="add-item-btn" onClick={() => handleOpenDialog()}>
              <Plus className="h-4 w-4" aria-hidden /> Add Type
            </button>
          </header>

          {loading ? (
            <div className="flex justify-center py-8">
              <Spinner />
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white shadow-sm">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-gray-200 bg-gray-50">
                  <tr>
                    <th className="px-4 py-3 font-semibold text-gray-700">Component Name</th>
                    <th className="px-4 py-3 font-semibold text-gray-700">Description</th>
                    <th className="px-4 py-3 text-right font-semibold text-gray-700">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {types.map((type) => (
                    <tr key={type._id} className="border-b border-gray-100 hover:bg-gray-50">
                      <td className="px-4 py-3">{type.name}</td>
                      <td className="px-4 py-3">{type.description || 'N/A'}</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleOpenDialog(type)}
                          className="mr-2 inline-flex rounded p-1.5 text-[#D32F2F] hover:bg-red-50"
                          title="Edit"
                        >
                          <Pencil className="h-4 w-4" aria-hidden />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(type)}
                          className="inline-flex rounded p-1.5 text-red-600 hover:bg-red-50"
                          title="Delete"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <Modal
        open={dialogOpen}
        onClose={handleCloseDialog}
        title={isEditMode ? 'Edit Component Type' : 'Add New Component Type'}
        footer={
          <>
            <button
              type="button"
              onClick={handleCloseDialog}
              className="rounded border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="rounded bg-[#D32F2F] px-4 py-2 text-sm font-medium text-white hover:bg-[#B71C1C]"
            >
              {isEditMode ? 'Save Changes' : 'Add'}
            </button>
          </>
        }
      >
        <label className="block text-sm font-medium text-gray-700" htmlFor="typeName">
          Component Name
        </label>
        <input
          id="typeName"
          autoFocus
          required
          className={fieldClass}
          value={currentType.name}
          onChange={(e) => setCurrentType({ ...currentType, name: e.target.value })}
        />
        <label className="mt-3 block text-sm font-medium text-gray-700" htmlFor="typeDesc">
          Description (Optional)
        </label>
        <input
          id="typeDesc"
          className={fieldClass}
          value={currentType.description}
          onChange={(e) => setCurrentType({ ...currentType, description: e.target.value })}
        />
      </Modal>

      <Toast
        open={snackbar.open}
        message={snackbar.message}
        severity={snackbar.severity}
        onClose={() => setSnackbar({ ...snackbar, open: false })}
      />
    </PageLayout>
  );
};

export default ManageComponentTypes;
