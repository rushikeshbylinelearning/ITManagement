import React, { useState, useEffect, useCallback } from 'react';
import { Plus, Pencil, Trash2, X } from 'lucide-react';
import Spinner from '@/components/ui/Spinner';
import Modal from '@/components/ui/Modal';
import Toast from '@/components/ui/Toast';
import Pagination from '@/components/ui/Pagination';

const fieldClass =
  'w-full rounded border border-gray-300 px-3 py-2 text-sm focus:border-[#D32F2F] focus:outline-none focus:ring-1 focus:ring-[#D32F2F]';
import api from '@/services/api'; // ✅ CHANGED: Use the global Axios instance
import "../styles/AllocationPage.css";

const HRInventoryPage = () => {
  // State variables
  const [items, setItems] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // ✅ ADDED: State for pagination
  const [pagination, setPagination] = useState({
    page: 1,
    pageSize: 10,
    total: 0,
  });

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState('add');
  const [currentItem, setCurrentItem] = useState(null);

  // Snackbar state
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' });

  // ✅ UPDATED: fetchData now handles pagination
  const fetchData = useCallback(async (page = 1, pageSize = 10) => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page, pageSize });
      
      // Fetch HR items with pagination and users in parallel
      const [hrItemsResponse, usersResponse] = await Promise.all([
        api.get(`/hr-inventory?${params.toString()}`),
        api.get('/users'),
      ]);
      
      setItems(hrItemsResponse.data.items || []);
      setPagination({
          page: hrItemsResponse.data.page,
          pageSize: hrItemsResponse.data.pageSize,
          total: hrItemsResponse.data.total,
      });
      setUsers(usersResponse.data || []);

    } catch (err) {
      const errorMessage = err.response?.data?.msg || err.message || 'Error fetching data';
      setError(errorMessage);
      setSnackbar({ open: true, message: `Error: ${errorMessage}`, severity: 'error' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData(pagination.page, pagination.pageSize);
  }, [fetchData]); // Removed pagination dependencies to prevent re-fetch on state change, handled by page change handler

  const handlePageChange = (event, value) => {
    fetchData(value, pagination.pageSize);
  };

  // Modal handlers (no changes needed)
  const handleOpenModal = (mode, item = null) => {
    setModalMode(mode);
    if (mode === 'add') {
      setCurrentItem({
        type: '', name: '', brand: '',
        quantity: 1, status: 'available',
        assignedTo: [],
        purchaseDate: null, remarks: ''
      });
    } else {
      const assignedToIds = item.assignedTo ? item.assignedTo.map(user => user._id) : [];
      setCurrentItem({ ...item, assignedTo: assignedToIds });
    }
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setCurrentItem(null);
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setCurrentItem(prev => ({ ...prev, [name]: value }));
  };
  
  const handleDateChange = (e) => {
    const { name, value } = e.target;
    setCurrentItem(prev => ({ ...prev, [name]: value ? value : null }));
  };

  // ✅ UPDATED: CRUD operations now use the global 'api' instance and refresh data
  const handleFormSubmit = async (e) => {
    e.preventDefault();
    const url = modalMode === 'add'
      ? `/hr-inventory`
      : `/hr-inventory/${currentItem._id}`;
    const method = modalMode === 'add' ? 'post' : 'put';

    const submissionData = { ...currentItem };
    
    if (submissionData.assignedTo.length > 0 && submissionData.status === 'available') {
        submissionData.status = 'assigned';
        submissionData.assignedDate = new Date().toISOString();
    }
    if (submissionData.assignedTo.length === 0 && submissionData.status === 'assigned') {
        submissionData.status = 'available';
        submissionData.assignedDate = null;
    }

    try {
      await api[method](url, submissionData);
      
      setSnackbar({ 
        open: true, 
        message: `Item ${modalMode === 'add' ? 'created' : 'updated'} successfully!`, 
        severity: 'success' 
      });
      handleCloseModal();
      fetchData(pagination.page, pagination.pageSize); // Refresh the current page
    } catch (err) {
      const errorMessage = err.response?.data?.msg || err.message || 'Operation failed';
      console.error("Form submission error:", err);
      setSnackbar({ open: true, message: `Error: ${errorMessage}`, severity: 'error' });
    }
  };

  const handleDelete = async (id) => {
    if (window.confirm('Are you sure you want to delete this item? This action cannot be undone.')) {
      try {
        await api.delete(`/hr-inventory/${id}`);
        setSnackbar({ open: true, message: 'Item deleted successfully.', severity: 'warning' });
        // If the last item on a page is deleted, go to the previous page
        if (items.length === 1 && pagination.page > 1) {
            fetchData(pagination.page - 1, pagination.pageSize);
        } else {
            fetchData(pagination.page, pagination.pageSize);
        }
      } catch (err) {
        const errorMessage = err.response?.data?.msg || err.message || 'Failed to delete item';
        console.error("Delete error:", err);
        setSnackbar({ open: true, message: `Error: ${errorMessage}`, severity: 'error' });
      }
    }
  };


  const renderStatusBadge = (status) => (
    <span className={`status-badge ${status}`}>{status.replace('-', ' ')}</span>
  );

  if (loading && items.length === 0) {
    return (
      <div className="allocation-page-container">
        <div className="allocation-page-feedback-wrapper">
          <Spinner className="h-12 w-12" />
          <p className="allocation-page-loading-text">Loading HR Inventory...</p>
        </div>
      </div>
    );
  }

  if (error && items.length === 0) {
    return (
      <div className="allocation-page-container">
        <div className="allocation-page-feedback-wrapper">
          <h2 className="error-text text-lg font-semibold">Failed to load data.</h2>
          <p>{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="allocation-page-container">
      <div className="allocation-content-wrapper">
        <header className="allocation-list-header">
          <h1 className="allocation-list-title">HR Inventory Management</h1>
          <button className="new-allocation-btn" onClick={() => handleOpenModal('add')}>
            <Plus className="h-4 w-4" aria-hidden /> Add New Item
          </button>
        </header>
        <div className="scrollable-area">
          <div className="allocation-table-container">
            <table className="allocation-list-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Type</th>
                  <th>Quantity</th>
                  <th>Status</th>
                  <th>Assigned To</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item._id} onClick={() => handleOpenModal('edit', item)} className="clickable-row">
                    <td data-label="Name">
                      <div>
                        <strong>{item.name}</strong>
                        <br />
                        <small>{item.brand}</small>
                      </div>
                    </td>
                    <td data-label="Type">{item.type}</td>
                    <td data-label="Quantity">{item.quantity}</td>
                    <td data-label="Status">{renderStatusBadge(item.status)}</td>
                    <td data-label="Assigned To">
                      {item.assignedTo && item.assignedTo.length > 0
                        ? item.assignedTo.map(u => u.name).join(', ')
                        : '—'}
                    </td>
                    <td data-label="Actions" className="actions-cell" onClick={(e) => e.stopPropagation()}>
                      <button className="action-btn edit" onClick={() => handleOpenModal('edit', item)} title="Edit Item">
                        <Pencil className="h-4 w-4" aria-hidden />
                      </button>
                      <button className="action-btn delete" onClick={() => handleDelete(item._id)} title="Delete Item">
                        <Trash2 className="h-4 w-4" aria-hidden />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* ✅ ADDED: Pagination Controls */}
          {pagination.total > 0 && (
            <div className="flex justify-center" style={{ padding: 'var(--spacing-4)' }}>
              <Pagination
                count={Math.ceil(pagination.total / pagination.pageSize)}
                page={pagination.page}
                onChange={handlePageChange}
              />
            </div>
          )}
        </div>
      </div>

      <form onSubmit={handleFormSubmit}>
        <Modal
          open={isModalOpen}
          onClose={handleCloseModal}
          wide
          title={modalMode === 'add' ? 'Add New HR Item' : 'Edit HR Item'}
          footer={
            <>
              <button type="button" onClick={handleCloseModal} className="rounded border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">
                Cancel
              </button>
              <button type="submit" className="rounded bg-[#D32F2F] px-4 py-2 text-sm font-medium text-white hover:bg-[#B71C1C]">
                {modalMode === 'add' ? 'Create Item' : 'Save Changes'}
              </button>
            </>
          }
        >
          {currentItem ? (
            <div className="dialog-content grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-medium text-gray-700 sm:col-span-2">
                Item Name
                <input name="name" required className={fieldClass} value={currentItem.name} onChange={handleInputChange} />
              </label>
              <label className="block text-sm font-medium text-gray-700 sm:col-span-2">
                Item Type (e.g., Pen, Diary)
                <input name="type" required className={fieldClass} value={currentItem.type} onChange={handleInputChange} />
              </label>
              <label className="block text-sm font-medium text-gray-700">
                Brand
                <input name="brand" className={fieldClass} value={currentItem.brand} onChange={handleInputChange} />
              </label>
              <label className="block text-sm font-medium text-gray-700">
                Quantity
                <input name="quantity" type="number" min={0} required className={fieldClass} value={currentItem.quantity} onChange={handleInputChange} />
              </label>
              <label className="block text-sm font-medium text-gray-700 sm:col-span-2">
                Status
                <select name="status" className={fieldClass} value={currentItem.status} onChange={handleInputChange}>
                  <option value="available">Available</option>
                  <option value="assigned">Assigned</option>
                  <option value="in-repair">In Repair</option>
                  <option value="decommissioned">Decommissioned</option>
                </select>
              </label>
              <label className="block text-sm font-medium text-gray-700 sm:col-span-2">
                Assign To (hold Ctrl/Cmd for multiple)
                <select
                  name="assignedTo"
                  multiple
                  className={`${fieldClass} min-h-[100px]`}
                  value={currentItem.assignedTo || []}
                  onChange={(e) => {
                    const selected = Array.from(e.target.selectedOptions, (opt) => opt.value);
                    setCurrentItem((prev) => ({ ...prev, assignedTo: selected }));
                  }}
                >
                  {users.map((u) => (
                    <option key={u._id} value={u._id}>{u.name} ({u.email})</option>
                  ))}
                </select>
              </label>
              <label className="form-control-full-width block text-sm font-medium text-gray-700 sm:col-span-2">
                Purchase Date
                <input
                  name="purchaseDate"
                  type="date"
                  className={fieldClass}
                  value={currentItem.purchaseDate ? currentItem.purchaseDate.split('T')[0] : ''}
                  onChange={handleDateChange}
                />
              </label>
              <label className="form-control-full-width block text-sm font-medium text-gray-700 sm:col-span-2">
                Remarks
                <textarea name="remarks" rows={3} className={fieldClass} value={currentItem.remarks} onChange={handleInputChange} />
              </label>
            </div>
          ) : null}
        </Modal>
      </form>

      <Toast
        open={snackbar.open}
        message={snackbar.message}
        severity={snackbar.severity}
        onClose={() => setSnackbar((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
};

export default HRInventoryPage;