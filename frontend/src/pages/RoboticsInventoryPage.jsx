// pages/RoboticsInventoryPage.jsx

import React, { useState, useEffect, useMemo, useRef } from 'react';
import api from '@/services/api';
import { useViewportTableRows } from '@/hooks/useViewportTableRows';
import "../styles/AllocationPage.css";
import ListPageHero from '@/components/ListPageHero';

import { Search, Plus, Pencil, Trash2 } from 'lucide-react';
import Spinner from '@/components/ui/Spinner';
import Banner from '@/components/ui/Banner';
import Modal from '@/components/ui/Modal';
import Toast from '@/components/ui/Toast';
import Pagination from '@/components/ui/Pagination';

const fieldClass =
  'w-full rounded border border-gray-300 px-3 py-2 text-sm focus:border-[#D32F2F] focus:outline-none focus:ring-1 focus:ring-[#D32F2F]';

// --- Component Configuration (No changes here) ---
const allFormFields = [
  { id: 'partName', label: 'Part Name', required: true },
  { id: 'sku', label: 'SKU / Part Number' },
  { id: 'manufacturer', label: 'Manufacturer' },
  {
    id: 'partType',
    label: 'Part Type',
    required: true,
    type: 'select',
    options: [
        'Sensor', 'Motor', 'Controller', 'Microprocessor', 'Microcontroller', 'Motor Driver',
        'Actuator', 'Actuator/Motor', 'Mechanical Part', 'Chassis', 'Battery', 'Misc'
    ]
  },
  { id: 'quantity', label: 'Quantity', required: true, type: 'number' },
  { id: 'location', label: 'Storage Location' },
  { id: 'supplier', label: 'Supplier' },
  { id: 'purchaseDate', label: 'Purchase Date', type: 'date' },
  { id: 'datasheetUrl', label: 'Datasheet URL' },
  { id: 'notes', label: 'Notes / Details', multiline: true, rows: 3 },
];

const displayColumns = [
  { id: 'partName', label: 'Part Name', sortKey: 'partName', filterKey: 'partName' },
  { id: 'partType', label: 'Type', sortKey: 'partType', filterKey: 'partType' },
  { id: 'quantity', label: 'Quantity', sortKey: 'quantity' },
  { id: 'notes', label: 'Details', sortKey: 'notes' },
  { id: 'location', label: 'Location', sortKey: 'location', filterKey: 'location' },
  { id: 'lastUpdated', label: 'Last Updated', sortKey: 'updatedAt' },
];

const initialFormState = allFormFields.reduce((acc, col) => ({ ...acc, [col.id]: '' }), {});
const searchableKeys = ['partName', 'partType', 'notes', 'location', 'sku', 'manufacturer', 'supplier'];
const getNestedValue = (obj, path) => path.split('.').reduce((o, i) => (o ? o[i] : null), obj);

function RoboticsInventoryPage() {
  // --- All states are defined first ---
  const [inventory, setInventory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = useViewportTableRows({ min: 8, max: 14, fallback: 10 });
  const [sortConfig, setSortConfig] = useState({ key: 'updatedAt', direction: 'desc' });
  const [dialogOpen, setDialogOpen] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [currentItemData, setCurrentItemData] = useState(initialFormState);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [itemToDelete, setItemToDelete] = useState(null);
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' });
  const [selectedItems, setSelectedItems] = useState([]);
  const [bulkDeleteConfirmOpen, setBulkDeleteConfirmOpen] = useState(false);
  const fileInputRef = useRef(null);
  const [isSelectionModeActive, setIsSelectionModeActive] = useState(false);
  const [filters, setFilters] = useState({});
  const [filterMenu, setFilterMenu] = useState({ anchorEl: null, columnId: null });
  const [tempFilterValues, setTempFilterValues] = useState([]);
  const [filterSearchTerm, setFilterSearchTerm] = useState('');

  const searchedInventory = useMemo(() => {
    return inventory.filter(item =>
        searchTerm === '' ? true : searchableKeys.some(key =>
            item[key] && String(item[key]).toLowerCase().includes(searchTerm.toLowerCase())
        )
    );
  }, [inventory, searchTerm]);

  const filteredInventory = useMemo(() => {
    const activeFilterKeys = Object.keys(filters).filter(key => filters[key]?.length > 0);
    if (activeFilterKeys.length === 0) return searchedInventory;
    return searchedInventory.filter(item => {
        return activeFilterKeys.every(key => {
            const itemValue = getNestedValue(item, key);
            return filters[key].includes(String(itemValue || 'N/A'));
        });
    });
  }, [searchedInventory, filters]);

  const sortedInventory = useMemo(() => {
    if (!sortConfig.key) return filteredInventory;
    return [...filteredInventory].sort((a, b) => {
      const aValue = getNestedValue(a, sortConfig.key);
      const bValue = getNestedValue(b, sortConfig.key);
      if (aValue === null || aValue === undefined) return 1;
      if (bValue === null || bValue === undefined) return -1;
      const valA = typeof aValue === 'string' ? aValue.toLowerCase() : aValue;
      const valB = typeof bValue === 'string' ? bValue.toLowerCase() : bValue;
      if (valA < valB) return sortConfig.direction === 'asc' ? -1 : 1;
      if (valA > valB) return sortConfig.direction === 'asc' ? 1 : -1;
      return 0;
    });
  }, [filteredInventory, sortConfig]);

  const currentItems = sortedInventory.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const fetchInventory = async () => {
    try { setLoading(true); const res = await api.get('/robotics-inventory'); setInventory(res.data); setError(''); } catch (err) { setError('Could not load inventory data. Please try again later.'); } finally { setLoading(false); }
  };
  useEffect(() => {
    fetchInventory();
  }, []);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.ctrlKey && event.key.toLowerCase() === 'a') {
        event.preventDefault();
        if (isSelectionModeActive) {
          setSelectedItems([]);
          setIsSelectionModeActive(false);
        } else {
          setIsSelectionModeActive(true);
          setSelectedItems(sortedInventory.map(item => item._id));
        }
      }
      if (event.key === 'Escape') {
          setIsSelectionModeActive(false);
          setSelectedItems([]);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isSelectionModeActive, sortedInventory]);

  const handleImportClick = () => fileInputRef.current.click();
  const handleFileChange = async (event) => {
    const file = event.target.files[0]; if (!file) return; const formData = new FormData(); formData.append('file', file); setLoading(true); try { const res = await api.post('/robotics-inventory/import', formData, { headers: { 'Content-Type': 'multipart/form-data' } }); setSnackbar({ open: true, message: res.data.msg, severity: 'success' }); await fetchInventory(); } catch (err) { setSnackbar({ open: true, message: `Import failed: ${err.response?.data?.msg || 'Please check file format.'}`, severity: 'error' }); } finally { setLoading(false); event.target.value = null; }
  };
  const handleSortRequest = (property) => {
    const isAsc = sortConfig.key === property && sortConfig.direction === 'asc'; setSortConfig({ key: property, direction: isAsc ? 'desc' : 'asc' });
  };
  const handleOpenDialog = (item = null) => {
    if (item) { const formData = { ...item }; if (formData.purchaseDate) formData.purchaseDate = new Date(formData.purchaseDate).toISOString().split('T')[0]; setCurrentItemData(formData); setIsEditMode(true); } else { setCurrentItemData(initialFormState); setIsEditMode(false); } setDialogOpen(true);
  };
  const handleFormChange = (e) => {
    const { name, value } = e.target; setCurrentItemData({ ...currentItemData, [name]: value });
  };
  const handleSaveItem = async () => {
    try { if (isEditMode) { const response = await api.put(`/robotics-inventory/${currentItemData._id}`, currentItemData); setInventory(inventory.map(i => i._id === response.data._id ? response.data : i)); setSnackbar({ open: true, message: 'Item updated successfully!', severity: 'success' }); } else { const response = await api.post('/robotics-inventory', currentItemData); setInventory([...inventory, response.data]); setSnackbar({ open: true, message: 'Item added successfully!', severity: 'success' }); } setDialogOpen(false); } catch (err) { setSnackbar({ open: true, message: `Error: ${err.response?.data?.msg || 'Operation failed.'}`, severity: 'error' }); }
  };
  const handleDeleteItem = async () => {
    if (!itemToDelete) return; try { await api.delete(`/robotics-inventory/${itemToDelete._id}`); setInventory(inventory.filter(i => i._id !== itemToDelete._id)); setSnackbar({ open: true, message: 'Item deleted!', severity: 'warning' }); } catch (err) { setSnackbar({ open: true, message: 'Failed to delete item.', severity: 'error' }); } setDeleteConfirmOpen(false); setItemToDelete(null);
  };
  const handleExecuteBulkDelete = async () => {
    setLoading(true); try { await api.post('/robotics-inventory/bulk-delete', { ids: selectedItems }); setInventory(inventory.filter(item => !selectedItems.includes(item._id))); setSnackbar({ open: true, message: `${selectedItems.length} items deleted!`, severity: 'warning' }); } catch (err) { setSnackbar({ open: true, message: `Error: ${err.response?.data?.msg || 'Bulk delete failed.'}`, severity: 'error' }); } finally { setBulkDeleteConfirmOpen(false); setSelectedItems([]); setLoading(false); setIsSelectionModeActive(false); }
  };
  const handleSelectAllOnPage = (event) => {
    if (event.target.checked) {
      setSelectedItems(currentItems.map((item) => item._id));
    } else {
      setSelectedItems([]);
    }
  };
  const handleSelectOne = (event, id) => {
    if (!isSelectionModeActive) setIsSelectionModeActive(true);
    if (selectedItems.includes(id)) {
      setSelectedItems(selectedItems.filter(itemId => itemId !== id));
    } else {
      setSelectedItems([...selectedItems, id]);
    }
  };
  const handleOpenFilterMenu = (event, column) => {
    setFilterMenu({ anchorEl: event.currentTarget, columnId: column.filterKey });
    setTempFilterValues(filters[column.filterKey] || []);
  };
  const handleCloseFilterMenu = () => {
    setFilterMenu({ anchorEl: null, columnId: null });
    setTempFilterValues([]);
    setFilterSearchTerm('');
  };
  const handleTempFilterChange = (value) => {
    setTempFilterValues(prev =>
        prev.includes(value) ? prev.filter(v => v !== value) : [...prev, value]
    );
  };
  const handleApplyFilters = () => {
    setFilters(prev => ({ ...prev, [filterMenu.columnId]: tempFilterValues }));
    setCurrentPage(1);
    handleCloseFilterMenu();
  };
  const handleClearColumnFilter = () => {
    setFilters(prev => {
        const newFilters = {...prev};
        delete newFilters[filterMenu.columnId];
        return newFilters;
    });
    setCurrentPage(1);
    handleCloseFilterMenu();
  };
  const allFilterOptions = useMemo(() => {
    if (!filterMenu.columnId) return [];
    const values = searchedInventory.map(item => String(getNestedValue(item, filterMenu.columnId) || 'N/A'));
    return [...new Set(values)].sort();
  }, [filterMenu.columnId, searchedInventory]);
  const displayedFilterOptions = useMemo(() => {
    if (!filterSearchTerm) return allFilterOptions;
    return allFilterOptions.filter(opt => opt.toLowerCase().includes(filterSearchTerm.toLowerCase()));
  }, [allFilterOptions, filterSearchTerm]);

  const renderCellContent = (item, columnId) => {
    switch (columnId) {
      case 'datasheetUrl':
        return item.datasheetUrl ? <a href={item.datasheetUrl} target="_blank" rel="noopener noreferrer" className="text-[#D32F2F] hover:underline">View</a> : 'N/A';
      case 'lastUpdated':
        return new Date(item.updatedAt).toLocaleString();
      default:
        return item[columnId] || 'N/A';
    }
  };

  if (error) return <div className="p-4"><Banner severity="error">{error}</Banner></div>;

  return (
    <div className="allocation-page-container">
        <input type="file" ref={fileInputRef} onChange={handleFileChange} style={{ display: 'none' }} accept=".xlsx, .xls, .csv" />
        <div className="list-page">
            <ListPageHero
                overline="IT & Robotics"
                titleAccent="Robotics"
                titleRest="Inventory"
                stats={[
                    { label: `${sortedInventory.length} item${sortedInventory.length !== 1 ? 's' : ''}`, accent: true },
                ]}
                actions={(
                    <button type="button" className="list-page-btn list-page-btn--primary" onClick={() => handleOpenDialog()}>
                        <Plus className="h-4 w-4" aria-hidden /> New Item
                    </button>
                )}
            />
            <div className="list-page-filters allocation-filters-container">
                <div className="filter-input-group">
                    <Search className="filter-icon h-4 w-4" aria-hidden />
                    <input type="text" className="filter-input has-icon" placeholder="Search robotics inventory..."
                        value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
                </div>
            </div>
            {loading ? (
                <div className="allocation-page-feedback-wrapper">
                    <Spinner className="h-12 w-12" />
                    <p className="allocation-page-loading-text">Loading Robotics Inventory...</p>
                </div>
            ) : (
                <div className="list-page-scroll-area scrollable-area">
                    <div className="allocation-table-container">
                        <table className="allocation-list-table">
                            <thead>
                                <tr>
                                    <th>Sr. No.</th>
                                    {displayColumns.map(column => (
                                        <th key={column.id}>{column.label}</th>
                                    ))}
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {currentItems.map((item, index) => (
                                    <tr key={item._id} onClick={() => handleOpenDialog(item)} className="clickable-row">
                                        <td data-label="Sr. No.">{(currentPage - 1) * itemsPerPage + index + 1}</td>
                                        {displayColumns.map(column => (
                                            <td key={column.id} data-label={column.label}>
                                                {renderCellContent(item, column.id)}
                                            </td>
                                        ))}
                                        <td data-label="Actions" className="actions-cell" onClick={(e) => e.stopPropagation()}>
                                            <button type="button" className="action-btn edit" onClick={(e) => { e.stopPropagation(); handleOpenDialog(item);}} title="Edit Item"><Pencil className="h-4 w-4" aria-hidden /></button>
                                            <button type="button" className="action-btn delete" onClick={(e) => { e.stopPropagation(); setItemToDelete(item); setDeleteConfirmOpen(true); }} title="Delete Item"><Trash2 className="h-4 w-4" aria-hidden /></button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <div className="list-page-pagination">
                        <Pagination
                          count={Math.ceil(sortedInventory.length / itemsPerPage)}
                          page={currentPage}
                          onChange={(e, value) => setCurrentPage(value)}
                        />
                    </div>
                </div>
            )}
        </div>

        {filterMenu.anchorEl ? (
          <>
            <div className="fixed inset-0 z-[1200]" onClick={handleCloseFilterMenu} aria-hidden />
            <div
              className="filter-menu-paper fixed z-[1210] max-h-80 min-w-[240px] overflow-auto rounded-lg border border-gray-200 bg-white shadow-lg"
              style={{
                top: filterMenu.anchorEl.getBoundingClientRect().bottom + 4,
                left: Math.min(filterMenu.anchorEl.getBoundingClientRect().left, window.innerWidth - 260),
              }}
            >
              <div className="filter-menu-search-box p-2">
                <div className="relative">
                  <Search className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" aria-hidden />
                  <input className="w-full rounded border border-gray-300 py-1.5 pl-8 pr-2 text-sm" placeholder="Search values..." value={filterSearchTerm} onChange={(e) => setFilterSearchTerm(e.target.value)} />
                </div>
              </div>
              <hr />
              <ul className="filter-menu-list p-2">
                {displayedFilterOptions.map((option) => (
                  <li key={option} className="filter-menu-list-item flex items-center gap-2 py-0.5">
                    <input type="checkbox" checked={tempFilterValues.includes(option)} onChange={() => handleTempFilterChange(option)} />
                    <span className="text-sm">{option}</span>
                  </li>
                ))}
              </ul>
              <hr />
              <div className="filter-menu-actions flex justify-end gap-2 p-2">
                <button type="button" onClick={handleClearColumnFilter} disabled={!filters[filterMenu.columnId]?.length && tempFilterValues.length === 0} className="rounded border border-gray-300 px-3 py-1 text-sm disabled:opacity-50">Clear</button>
                <button type="button" onClick={handleApplyFilters} className="rounded bg-[#D32F2F] px-3 py-1 text-sm text-white hover:bg-[#B71C1C]">Apply</button>
              </div>
            </div>
          </>
        ) : null}

        <Modal
          open={dialogOpen}
          onClose={() => setDialogOpen(false)}
          wide
          title={isEditMode ? 'Update Robotics Item' : 'Add New Robotics Item'}
          footer={
            <>
              <button type="button" onClick={() => setDialogOpen(false)} className="rounded border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">Cancel</button>
              <button type="button" onClick={handleSaveItem} className="rounded bg-[#D32F2F] px-4 py-2 text-sm font-medium text-white hover:bg-[#B71C1C]">{isEditMode ? 'Save Changes' : 'Add Item'}</button>
            </>
          }
        >
          <div className="dialog-content-grid grid gap-4 sm:grid-cols-2">
            {allFormFields.map((field) => {
              if (field.type === 'select') {
                return (
                  <label key={field.id} className="block text-sm font-medium text-gray-700">
                    {field.label}{field.required ? ' *' : ''}
                    <select name={field.id} required={field.required} className={fieldClass} value={currentItemData[field.id] || ''} onChange={handleFormChange}>
                      {field.options.map((opt) => <option key={opt} value={opt}>{opt}</option>)}
                    </select>
                  </label>
                );
              }
              if (field.multiline) {
                return (
                  <label key={field.id} className="block text-sm font-medium text-gray-700 sm:col-span-2">
                    {field.label}
                    <textarea name={field.id} rows={field.rows || 3} className={fieldClass} value={currentItemData[field.id] || ''} onChange={handleFormChange} required={field.required} />
                  </label>
                );
              }
              return (
                <label key={field.id} className="block text-sm font-medium text-gray-700">
                  {field.label}{field.required ? ' *' : ''}
                  <input name={field.id} type={field.type || 'text'} required={field.required} className={fieldClass} value={currentItemData[field.id] || ''} onChange={handleFormChange} />
                </label>
              );
            })}
          </div>
        </Modal>

        <Modal
          open={deleteConfirmOpen}
          onClose={() => setDeleteConfirmOpen(false)}
          title="Confirm Deletion"
          footer={
            <>
              <button type="button" onClick={() => setDeleteConfirmOpen(false)} className="rounded border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">Cancel</button>
              <button type="button" onClick={handleDeleteItem} className="rounded bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700">Delete</button>
            </>
          }
        >
          <p className="text-sm">Delete &quot;{itemToDelete?.partName}&quot; (SKU: {itemToDelete?.sku || 'N/A'})?</p>
        </Modal>

        <Modal
          open={bulkDeleteConfirmOpen}
          onClose={() => setBulkDeleteConfirmOpen(false)}
          title="Confirm Bulk Deletion"
          footer={
            <>
              <button type="button" onClick={() => setBulkDeleteConfirmOpen(false)} className="rounded border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">Cancel</button>
              <button type="button" onClick={handleExecuteBulkDelete} className="rounded bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700">Delete All</button>
            </>
          }
        >
          <p className="text-sm">Are you sure you want to delete the <strong>{selectedItems.length}</strong> selected items? This action cannot be undone.</p>
        </Modal>

        <Toast
          open={snackbar.open}
          message={snackbar.message}
          severity={snackbar.severity}
          onClose={() => setSnackbar({ ...snackbar, open: false })}
        />
    </div>
  );
}

export default RoboticsInventoryPage;