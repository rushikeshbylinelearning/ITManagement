import React, { useEffect, useState, useMemo, useCallback, createContext, useContext } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import api from '@/services/api';
import '@/styles/HRInventoryPage.css';

// ICONS
const PlusIcon = () => <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" viewBox="0 0 16 16"><path d="M8 4a.5.5 0 0 1 .5.5v3h3a.5.5 0 0 1 0 1h-3v3a.5.5 0 0 1-1 0v-3h-3a.5.5 0 0 1 0-1h3v-3A.5.5 0 0 1 8 4z"/></svg>;
const EditIcon = () => <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" viewBox="0 0 16 16"><path d="M12.854.146a.5.5 0 0 0-.707 0L10.5 1.793 14.207 5.5l1.647-1.646a.5.5 0 0 0 0-.708l-3-3zm-4.208 6.06L6.5 5.207 2.75 8.957 2.25 12l3.043-.543L8.646 6.206zM16 14a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2V2a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12zM2 2a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V2a1 1 0 0 0-1-1H2z"/></svg>;
const DeleteIcon = () => <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" viewBox="0 0 16 16"><path d="M5.5 5.5A.5.5 0 0 1 6 6v6a.5.5 0 0 1-1 0V6a.5.5 0 0 1 .5-.5zm2.5 0a.5.5 0 0 1 .5.5v6a.5.5 0 0 1-1 0V6a.5.5 0 0 1 .5-.5zm3 .5a.5.5 0 0 0-1 0v6a.5.5 0 0 0 1 0V6z"/><path fillRule="evenodd" d="M14.5 3a1 1 0 0 1-1 1H13v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V4h-.5a1 1 0 0 1-1-1V2a1 1 0 0 1 1-1H6a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1h3.5a1 1 0 0 1 1 1v1zM4.118 4 4 4.059V13a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1V4.059L11.882 4H4.118zM2.5 3V2h11v1h-11z"/></svg>;

const defaultForm = { type: '', name: '', brand: '', quantity: 1, status: 'available', assignedTo: '', purchaseDate: '', assignedDate: '', remarks: '' };

// SHARED CONTEXT & PROVIDER
const HRInventoryContext = createContext(null);

export const HRInventoryProvider = ({ children }) => {
  const [items, setItems] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [itemsResponse, usersResponse] = await Promise.all([
        api.get('/hr-inventory'),
        api.get('/users')
      ]);
      setItems(Array.isArray(itemsResponse.data) ? itemsResponse.data : []);
      setUsers(Array.isArray(usersResponse.data) ? usersResponse.data : []);
    } catch (err) {
      console.error("API Fetch Error:", err);
      setError("Failed to fetch inventory data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const saveItem = async (itemData) => {
    const isEditing = !!itemData._id;
    try {
      const endpoint = isEditing ? `/hr-inventory/${itemData._id}` : '/hr-inventory';
      await api[isEditing ? 'put' : 'post'](endpoint, itemData);
      await fetchData();
      return { success: true, message: `Item ${isEditing ? 'updated' : 'added'} successfully.` };
    } catch (err) {
      return { success: false, message: `Failed to ${isEditing ? 'update' : 'add'} item.` };
    }
  };

  const deleteItem = async (itemId) => {
    try {
      await api.delete(`/hr-inventory/${itemId}`);
      await fetchData();
      return { success: true, message: 'Item deleted successfully.' };
    } catch (err) {
      return { success: false, message: 'Failed to delete item.' };
    }
  };

  const value = { items, users, loading, error, saveItem, deleteItem, fetchData };

  return (
    <HRInventoryContext.Provider value={value}>
      {children}
    </HRInventoryContext.Provider>
  );
};

export const useHRInventory = () => {
    const context = useContext(HRInventoryContext);
    if (!context) throw new Error('useHRInventory must be used within an HRInventoryProvider');
    return context;
};

// MAIN PAGE COMPONENT
const HRInventoryPage = () => {
  const { items, users, loading, error, saveItem, deleteItem } = useHRInventory();
  const navigate = useNavigate();
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [currentItem, setCurrentItem] = useState(null);
  const [form, setForm] = useState(defaultForm);
  const [searchTerm, setSearchTerm] = useState('');
  const [notification, setNotification] = useState({ show: false, message: '', type: '' });
  const [searchParams, setSearchParams] = useSearchParams();
  const categoryFilter = searchParams.get('category');

  useEffect(() => {
    // If a category filter is in the URL, apply it to the search term as well for user clarity
    if (categoryFilter) {
      setSearchTerm(categoryFilter);
    }
  }, [categoryFilter]);


  const showNotification = (message, type = 'success') => {
    setNotification({ show: true, message, type });
    setTimeout(() => setNotification({ show: false, message: '', type: '' }), 3000);
  };

  const filteredItems = useMemo(() => {
    let tempItems = [...(items || [])];
    const lowerSearch = searchTerm.toLowerCase();
    
    if (lowerSearch) {
        tempItems = tempItems.filter(item =>
            ['name', 'type', 'brand'].some(key => item[key]?.toLowerCase().includes(lowerSearch)) ||
            item.assignedTo?.name.toLowerCase().includes(lowerSearch)
        );
    }
    return tempItems.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }, [items, searchTerm]);

  const handleOpenModal = (item = null) => {
    setCurrentItem(item);
    setForm(item ? { ...defaultForm, ...item, assignedTo: item.assignedTo?._id || '' } : defaultForm);
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setCurrentItem(null);
    setForm(defaultForm);
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setForm(prev => ({ ...prev, [name]: value }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.type || !form.name) return;

    const payload = { ...form };
    
    if (!form.assignedTo) {
        payload.status = 'available';
        payload.assignedTo = null;
        payload.assignedDate = null;
    } else {
        payload.status = 'assigned';
        payload.assignedDate = payload.assignedDate || new Date().toISOString().slice(0, 10);
    }
    payload.quantity = parseInt(payload.quantity, 10) || 0;

    const result = await saveItem(payload);
    if (result.success) {
      handleCloseModal();
      showNotification(result.message, 'success');
    } else {
      showNotification(result.message, 'error');
    }
  };

  const handleDelete = async (itemId) => {
    if (window.confirm('Are you sure you want to delete this item?')) {
      const result = await deleteItem(itemId);
      showNotification(result.message, result.success ? 'success' : 'error');
    }
  };

  const getStatusChipClass = (status) => `status-chip status-${status?.toLowerCase().replace(/ /g, '-') || 'available'}`;

  return (
    <div className="hr-inventory-page-container">
      {notification.show && (<div className={`notification ${notification.type}`}>{notification.message}</div>)}
      <div className="hr-inventory-content-wrapper">
        <header className="hr-inventory-list-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--spacing-4)' }}>
            <h1 className="hr-inventory-list-title">HR Inventory List</h1>
            <div className="dashboard-nav-buttons">
              <button className="nav-btn" onClick={() => navigate('/hr')}>Dashboard</button>
              <button className="nav-btn active">Inventory List</button>
            </div>
          </div>
          <button className="new-item-btn" onClick={() => handleOpenModal()}><PlusIcon /> Add Item</button>
        </header>

        <div className="hr-inventory-filters-container">
          <div className="filter-input-group">
            <input type="text" className="filter-input" placeholder="Search by name, type, brand or assigned person..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
            {categoryFilter && (<button className="clear-filter-btn" onClick={() => { setSearchParams({}); setSearchTerm(''); }}>× Clear Filter</button>)}
          </div>
        </div>
        
        <div className="scrollable-area">
          {loading ? (
            <div className="hr-inventory-page-feedback-wrapper"><div className="hr-inventory-page-spinner"></div></div>
          ) : error ? (
            <div className="feedback-message error">{error}</div>
          ) : (
            <div className="hr-inventory-table-container">
              <table className="hr-inventory-list-table">
                <thead>
                  <tr><th>Type</th><th>Name/Brand</th><th>Assigned To</th><th>Status</th><th>Quantity</th><th>Actions</th></tr>
                </thead>
                <tbody>
                  {filteredItems.length > 0 ? filteredItems.map(item => (
                    <tr key={item._id}>
                      <td data-label="Type">{item.type}</td>
                      <td data-label="Name/Brand">{item.name} {item.brand && `(${item.brand})`}</td>
                      <td data-label="Assigned To">{item.assignedTo?.name || 'N/A'}</td>
                      <td data-label="Status"><span className={getStatusChipClass(item.status)}>{item.status}</span></td>
                      <td data-label="Quantity">{item.quantity}</td>
                      <td data-label="Actions" className="actions-cell">
                        <button className="action-btn" onClick={() => handleOpenModal(item)}><EditIcon /></button>
                        <button className="action-btn delete" onClick={() => handleDelete(item._id)}><DeleteIcon /></button>
                      </td>
                    </tr>
                  )) : (
                    <tr><td colSpan="6" className="feedback-message">No items match your search.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {isModalOpen && (
        <div className="modal-overlay">
          <div className="modal-content">
            <form onSubmit={handleSave}>
              <div className="modal-header">
                <h2>{currentItem ? 'Edit Item' : 'Add New Item'}</h2>
                <button type="button" className="modal-close" onClick={handleCloseModal}>×</button>
              </div>
              <div className="modal-body">
                <div className="form-grid">
                  <div className="form-group"><label htmlFor="type">Type</label><input id="type" name="type" type="text" value={form.type} onChange={handleInputChange} required /></div>
                  <div className="form-group"><label htmlFor="name">Name</label><input id="name" name="name" type="text" value={form.name} onChange={handleInputChange} required /></div>
                  <div className="form-group"><label htmlFor="brand">Brand</label><input id="brand" name="brand" type="text" value={form.brand} onChange={handleInputChange} /></div>
                  <div className="form-group"><label htmlFor="quantity">Quantity</label><input id="quantity" name="quantity" type="number" min="0" value={form.quantity} onChange={handleInputChange} required /></div>
                  <div className="form-group"><label htmlFor="purchaseDate">Purchase Date</label><input id="purchaseDate" name="purchaseDate" type="date" value={form.purchaseDate ? form.purchaseDate.slice(0, 10) : ''} onChange={handleInputChange} /></div>
                  <div className="form-group"><label htmlFor="assignedTo">Assigned To</label><select id="assignedTo" name="assignedTo" value={form.assignedTo} onChange={handleInputChange}><option value="">-- Unassigned --</option>{(users || []).map(u => (<option key={u._id} value={u._id}>{u.name} ({u.employeeId})</option>))}</select></div>
                </div>
                <div className="form-group full-width"><label htmlFor="remarks">Remarks</label><textarea id="remarks" name="remarks" rows="3" value={form.remarks} onChange={handleInputChange}></textarea></div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn-secondary" onClick={handleCloseModal}>Cancel</button>
                <button type="submit" className="btn-primary">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default HRInventoryPage;