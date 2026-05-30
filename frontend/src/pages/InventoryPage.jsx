import React, { useState, useEffect, useMemo, Suspense, lazy } from 'react';
import api from '@/services/api';
import { useViewportTableRows } from '@/hooks/useViewportTableRows';
import "../styles/AllocationPage.css";
import ListPageHero from '@/components/ListPageHero';

// Lazy load heavy components
const WarrantyStatus = lazy(() => import('@/components/WarrantyStatus'));

import { Search, Plus, Pencil, Trash2 } from 'lucide-react';
import Spinner from '@/components/ui/Spinner';
import Banner from '@/components/ui/Banner';
import Modal from '@/components/ui/Modal';
import Toast from '@/components/ui/Toast';
import Pagination from '@/components/ui/Pagination';

const fieldClass =
  'w-full rounded border border-gray-300 px-3 py-2 text-sm focus:border-[#D32F2F] focus:outline-none focus:ring-1 focus:ring-[#D32F2F]';

// --- All configs remain the same ---
const allFormFields = [
  { id: 'componentType', label: 'Component Type', required: true, type: 'select_component' },
  { id: 'brand', label: 'Brand', required: true },
  { id: 'model', label: 'Model' },
  { id: 'serialNumber', label: 'Serial Number' },
  { id: 'status', label: 'Status', type: 'select', options: ['Unassigned', 'Assigned', 'In-Repair', 'Retired'] },
  { id: 'assignedTo', label: 'Assigned To', type: 'select_user' },
  { id: 'processor', label: 'Processor', group: 'cpu' },
  { id: 'ram', label: 'RAM', group: 'cpu' },
  { id: 'storage', label: 'Storage', group: 'cpu' },
  { id: 'graphicCard', label: 'Graphic Card', group: 'cpu' },
  { id: 'purchaseDate', label: 'Purchase Date', type: 'date' },
  { id: 'warrantyYears', label: 'Warranty (Years)', type: 'number' },
  { id: 'isWarrantyRegistered', label: 'Warranty Registered', type: 'checkbox' },
  { id: 'invoiceLink', label: 'Invoice Link' },
];
const baseDisplayColumns = [
  { id: 'componentType', label: 'Component', sortKey: 'componentType', filterKey: 'componentType' },
  { id: 'brandAndModel', label: 'Brand & Model', sortKey: 'brand', filterKey: 'brand' },
  { id: 'serialNumber', label: 'Serial No.', sortKey: 'serialNumber' },
  { id: 'warranty', label: 'Warranty', sortKey: 'warrantyExpiry' },
  { id: 'invoiceLink', label: 'Invoice' },
  { id: 'status', label: 'Status', sortKey: 'status', filterKey: 'status' },
  { id: 'lastUpdated', label: 'Last Updated', sortKey: 'updatedAt' },
];
const specColumns = [
    { id: 'processor', label: 'Processor', sortKey: 'specifications.processor', filterKey: 'specifications.processor' },
    { id: 'ram', label: 'RAM', sortKey: 'specifications.ram', filterKey: 'specifications.ram' },
    { id: 'graphicCard', label: 'Graphic Card', sortKey: 'specifications.graphicCard', filterKey: 'specifications.graphicCard' },
];
const initialFormState = allFormFields.reduce((acc, col) => ({ ...acc, [col.id]: col.type === 'checkbox' ? false : '' }), {});
const bulkUpdateableFields = [
    { id: 'status', label: 'Status', type: 'select', options: ['Unassigned', 'Assigned', 'In-Repair', 'Retired'] },
    { id: 'purchaseDate', label: 'Purchase Date', type: 'date' },
    { id: 'warrantyYears', label: 'Warranty (Years)', type: 'number' },
    { id: 'isWarrantyRegistered', label: 'Warranty Registered', type: 'boolean' }
];
const getNestedValue = (obj, path) => {
    if (!path) return undefined;
    return path.split('.').reduce((o, i) => (o && o[i] !== undefined) ? o[i] : null, obj);
}

function InventoryPage() {
  // All state declarations remain the same
  const [inventory, setInventory] = useState([]);
  const [users, setUsers] = useState([]);
  const [componentTypes, setComponentTypes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = useViewportTableRows({ min: 8, max: 14, fallback: 10 });
  const [sortConfig, setSortConfig] = useState({ key: 'updatedAt', direction: 'desc' });
  const [filters, setFilters] = useState({});
  const [filterMenu, setFilterMenu] = useState({ anchorEl: null, columnId: null });
  const [tempFilterValues, setTempFilterValues] = useState([]);
  const [filterSearchTerm, setFilterSearchTerm] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [currentItemData, setCurrentItemData] = useState(initialFormState);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [itemToDelete, setItemToDelete] = useState(null);
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' });
  const [selectedItems, setSelectedItems] = useState([]);
  const [bulkDeleteConfirmOpen, setBulkDeleteConfirmOpen] = useState(false);
  const [bulkUpdateDialogOpen, setBulkUpdateDialogOpen] = useState(false);
  const [bulkUpdateData, setBulkUpdateData] = useState({ field: '', value: '' });
  const [isSelectAllPages, setIsSelectAllPages] = useState(false);
  const [isSelectionModeActive, setIsSelectionModeActive] = useState(false);

  // All hooks and handlers (useEffect, useMemo, handleSave, etc.) remain exactly the same
  useEffect(() => {
    const fetchInitialData = async () => {
      setLoading(true);
      try {
        const [invRes, usersRes, typesRes] = await Promise.all([
          api.get('/inventory'),
          api.get('/users'),
          api.get('/component-types')
        ]);
        setInventory(invRes.data);
        setUsers(usersRes.data);
        setComponentTypes(typesRes.data);
        setError('');
      } catch (err) {
        setError('Could not load data. Ensure you are logged in and have the correct permissions.');
      } finally {
        setLoading(false);
      }
    };
    fetchInitialData();
  }, []);

  const searchedInventory = useMemo(() =>
    inventory.filter(item =>
      Object.values(item).some(value => String(value).toLowerCase().includes(searchTerm.toLowerCase())) ||
      Object.values(item.specifications || {}).some(value => String(value).toLowerCase().includes(searchTerm.toLowerCase()))
    ), [inventory, searchTerm]);

  const filteredInventory = useMemo(() => {
    const activeFilterKeys = Object.keys(filters).filter(key => filters[key]?.length > 0);
    if (activeFilterKeys.length === 0) return searchedInventory;
    return searchedInventory.filter(item => {
        return activeFilterKeys.every(key => {
            const itemValue = getNestedValue(item, key);
            return filters[key].includes(String(itemValue));
        });
    });
  }, [searchedInventory, filters]);

  // ===================================================================
  // === THE FIX: Updated sorting logic to hoist "Mouse" to the top ===
  // ===================================================================
  const sortedInventory = useMemo(() => {
    // Create a mutable copy of the filtered inventory
    const sortableInventory = [...filteredInventory];

    // First, apply the user's chosen sort configuration (e.g., by date, name)
    sortableInventory.sort((a, b) => {
        if (!sortConfig.key) return 0; // No sort key, maintain original order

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

    // NOW, APPLY THE SECONDARY "MOUSE FIRST" SORT
    // This sort will run after the primary sort and will not disrupt it
    // for items that are not "Mouse".
    sortableInventory.sort((a, b) => {
      const isAMouse = a.componentType === 'Mouse';
      const isBMouse = b.componentType === 'Mouse';

      // If 'a' is a Mouse and 'b' is not, 'a' comes first.
      if (isAMouse && !isBMouse) {
        return -1;
      }
      // If 'b' is a Mouse and 'a' is not, 'b' comes first.
      if (!isAMouse && isBMouse) {
        return 1;
      }
      // Otherwise (both are Mouse or neither are Mouse), keep their existing order.
      return 0;
    });
    
    return sortableInventory;

  }, [filteredInventory, sortConfig]);

  const currentItems = sortedInventory.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const shouldShowSpecColumns = useMemo(() =>
    currentItems.some(item => ['CPU', 'Laptop'].includes(item.componentType)),
    [currentItems]
  );

  const activeDisplayColumns = useMemo(() => {
      if (shouldShowSpecColumns) {
          const serialNumberIndex = baseDisplayColumns.findIndex(c => c.id === 'serialNumber');
          const newColumns = [...baseDisplayColumns];
          newColumns.splice(serialNumberIndex + 1, 0, ...specColumns);
          return newColumns;
      }
      return baseDisplayColumns;
  }, [shouldShowSpecColumns]);

  const handleSortRequest = (property) => {
    const isAsc = sortConfig.key === property && sortConfig.direction === 'asc';
    setSortConfig({ key: property, direction: isAsc ? 'desc' : 'asc' });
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
    setFilters(prev => ({
        ...prev,
        [filterMenu.columnId]: tempFilterValues,
    }));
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
    const values = searchedInventory.map(item => String(getNestedValue(item, filterMenu.columnId)));
    return [...new Set(values)].filter(v => v !== 'null' && v !== 'undefined' && v.trim() !== '').sort();
  }, [filterMenu.columnId, searchedInventory]);

  const displayedFilterOptions = useMemo(() => {
    if (!filterSearchTerm) return allFilterOptions;
    return allFilterOptions.filter(opt => opt.toLowerCase().includes(filterSearchTerm.toLowerCase()));
  }, [allFilterOptions, filterSearchTerm]);

  const handleSelectAllVisible = (event) => {
    if (event.target.checked) {
        const newSelected = [...new Set([...tempFilterValues, ...displayedFilterOptions])];
        setTempFilterValues(newSelected);
    } else {
        setTempFilterValues(tempFilterValues.filter(v => !displayedFilterOptions.includes(v)));
    }
  };
  const areAllVisibleSelected = displayedFilterOptions.length > 0 && displayedFilterOptions.every(opt => tempFilterValues.includes(opt));
  const isAnyVisibleSelected = displayedFilterOptions.some(opt => tempFilterValues.includes(opt));

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.ctrlKey && event.key.toLowerCase() === 'a') {
        event.preventDefault();
        setIsSelectionModeActive(true);
        setSelectedItems(currentItems.map(item => item._id));
      }
      if (event.key === 'Escape') {
        setIsSelectionModeActive(false);
        setSelectedItems([]);
        setIsSelectAllPages(false);
        handleCloseFilterMenu();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [currentItems]);

  const handleOpenDialog = (item = null) => {
    if (item) {
      const flattenedData = { ...item, ...(item.specifications || {}) };
      delete flattenedData.specifications;
      if (flattenedData.purchaseDate) flattenedData.purchaseDate = new Date(flattenedData.purchaseDate).toISOString().split('T')[0];
      setCurrentItemData(flattenedData);
      setIsEditMode(true);
    } else {
      setCurrentItemData(initialFormState);
      setIsEditMode(false);
    }
    setDialogOpen(true);
  };

  const handleFormChange = (e) => {
    const { name, value, type, checked } = e.target;
    const newData = { ...currentItemData, [name]: type === 'checkbox' ? checked : value };
    if (name === 'status' && value !== 'Assigned') newData.assignedTo = '';
    if (name === 'assignedTo' && value) newData.status = 'Assigned';
    setCurrentItemData(newData);
  };

  const handleSaveItem = async () => {
    const { componentType, brand, model, serialNumber, status, assignedTo, purchaseDate, warrantyYears, isWarrantyRegistered, invoiceLink, ...specs } = currentItemData;
    let dataToSave = { componentType, brand, model, serialNumber, status, assignedTo, purchaseDate, warrantyYears, isWarrantyRegistered, invoiceLink, specifications: specs };
    if (assignedTo === '') dataToSave.assignedTo = null;
    if (purchaseDate && warrantyYears > 0) {
      const pDate = new Date(purchaseDate);
      pDate.setFullYear(pDate.getFullYear() + Number(warrantyYears));
      dataToSave.warrantyExpiry = pDate;
    }
    try {
      if (isEditMode) {
        const response = await api.put(`/inventory/${currentItemData._id}`, dataToSave);
        setInventory(inventory.map(i => i._id === response.data._id ? response.data : i));
        setSnackbar({ open: true, message: 'Item updated successfully!', severity: 'success' });
      } else {
        const response = await api.post('/inventory', dataToSave);
        setInventory([...inventory, response.data]);
        setSnackbar({ open: true, message: 'Item added successfully!', severity: 'success' });
      }
      setDialogOpen(false);
    } catch (err) {
      setSnackbar({ open: true, message: `Error: ${err.response?.data?.msg || 'Operation failed.'}`, severity: 'error' });
    }
  };

  const handleDeleteItem = async () => {
    if (!itemToDelete) return;
    try {
      await api.delete(`/inventory/${itemToDelete._id}`);
      setInventory(inventory.filter(i => i._id !== itemToDelete._id));
      setSnackbar({ open: true, message: 'Item deleted!', severity: 'warning' });
    } catch (err) {
      setSnackbar({ open: true, message: `Error: ${err.response?.data?.msg || 'Failed to delete item.'}`, severity: 'error' });
    }
    setDeleteConfirmOpen(false);
  };

  const handleSearchChange = (e) => {
    setSearchTerm(e.target.value);
    setSelectedItems([]);
    setIsSelectAllPages(false);
    setCurrentPage(1);
  };

  const handlePageChange = (e, value) => {
    setCurrentPage(value);
    setSelectedItems([]);
    setIsSelectAllPages(false);
  };

  const handleSelectAll = (event) => {
    if (event.target.checked) {
      setSelectedItems(currentItems.map((item) => item._id));
      return;
    }
    setSelectedItems([]);
    setIsSelectAllPages(false);
  };

  const handleSelectAllFiltered = () => {
    setSelectedItems(sortedInventory.map((item) => item._id));
    setIsSelectAllPages(true);
  };

  const handleSelectOne = (event, id) => {
    const selectedIndex = selectedItems.indexOf(id);
    let newSelected = [];
    if (selectedIndex === -1) newSelected = newSelected.concat(selectedItems, id);
    else if (selectedIndex === 0) newSelected = newSelected.concat(selectedItems.slice(1));
    else if (selectedIndex === selectedItems.length - 1) newSelected = newSelected.concat(selectedItems.slice(0, -1));
    else if (selectedIndex > 0) newSelected = newSelected.concat(selectedItems.slice(0, selectedIndex), selectedItems.slice(selectedIndex + 1));

    setSelectedItems(newSelected);
    setIsSelectAllPages(false);
  };

  const handleBulkUpdateFieldChange = (e) => { setBulkUpdateData({ ...bulkUpdateData, field: e.target.value, value: '' }); };
  const handleBulkUpdateValueChange = (e) => { const { value, type, checked } = e.target; setBulkUpdateData({ ...bulkUpdateData, value: type === 'checkbox' ? checked : value }); };

  const handleExecuteBulkUpdate = async () => {
    if (!bulkUpdateData.field) {
        setSnackbar({ open: true, message: 'Please select a field to update.', severity: 'error'});
        return;
    }
    setLoading(true);
    try {
        await api.put('/inventory/bulk-update', { ids: selectedItems, field: bulkUpdateData.field, value: bulkUpdateData.value });
        const invRes = await api.get('/inventory');
        setInventory(invRes.data);
        setSnackbar({ open: true, message: `${selectedItems.length} items updated successfully!`, severity: 'success' });
        setBulkUpdateDialogOpen(false);
        setSelectedItems([]);
        setBulkUpdateData({ field: '', value: '' });
        setIsSelectAllPages(false);
    } catch (err) {
        setSnackbar({ open: true, message: `Error: ${err.response?.data?.msg || 'Bulk update failed.'}`, severity: 'error' });
    } finally {
        setLoading(false);
    }
  };

  const handleExecuteBulkDelete = async () => {
    setLoading(true);
    try {
        await api.post('/inventory/bulk-delete', { ids: selectedItems });
        setInventory(inventory.filter(item => !selectedItems.includes(item._id)));
        setSnackbar({ open: true, message: `${selectedItems.length} items deleted!`, severity: 'warning' });
    } catch (err) {
        setSnackbar({ open: true, message: `Error: ${err.response?.data?.msg || 'Bulk delete failed.'}`, severity: 'error' });
    } finally {
        setBulkDeleteConfirmOpen(false);
        setSelectedItems([]);
        setIsSelectAllPages(false);
        setLoading(false);
    }
  };

  const renderCellContent = (item, columnId) => {
    switch(columnId) {
        case 'componentType':
            return item.componentType;
        case 'brandAndModel':
            return `${item.brand} ${item.model || ''}`;
        case 'serialNumber':
            return item.serialNumber || 'N/A';
        case 'processor':
            return item.specifications?.processor || 'N/A';
        case 'ram':
            return item.specifications?.ram || 'N/A';
        case 'graphicCard':
            return item.specifications?.graphicCard || 'N/A';
        case 'warranty':
            return (
                <Suspense fallback={<Spinner className="h-4 w-4" />}>
                    <WarrantyStatus expiryDate={item.warrantyExpiry} />
                </Suspense>
            );
        case 'invoiceLink':
            return item.invoiceLink ? <a href={item.invoiceLink} target="_blank" rel="noopener noreferrer" className="text-[#D32F2F] hover:underline">View</a> : 'N/A';
        case 'status':
            return <span className={`status-chip status-${String(item.status).toLowerCase().replace(/\s+/g, '-')}`}>{item.status}</span>;
        case 'lastUpdated':
            return new Date(item.updatedAt).toLocaleString();
        default:
            return 'N/A';
    }
  };

  if (error) return <div className="p-4"><Banner severity="error">{error}</Banner></div>;

  const showSelectAllFilteredBanner = isSelectionModeActive && selectedItems.length === currentItems.length && !isSelectAllPages && sortedInventory.length > itemsPerPage;

  return (
    <div className="allocation-page-container">
      <div className="list-page">
        <ListPageHero
          overline="IT & Robotics"
          titleAccent="Component"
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
            <input type="text" className="filter-input has-icon" placeholder="Search component inventory..."
              value={searchTerm} onChange={handleSearchChange} />
          </div>
        </div>
        {loading ? (
          <div className="allocation-page-feedback-wrapper">
            <Spinner className="h-12 w-12" />
            <p className="allocation-page-loading-text">Loading Component Inventory...</p>
          </div>
        ) : (
          <div className="list-page-scroll-area scrollable-area">
            <div className="allocation-table-container">
              <table className="allocation-list-table">
                <thead>
                  <tr>
                    <th>Sr. No.</th>
                    {activeDisplayColumns.map(column => (
                      <th key={column.id}>{column.label}</th>
                    ))}
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {currentItems.map((item, index) => (
                    <tr key={item._id} onClick={() => handleOpenDialog(item)} className="clickable-row">
                      <td data-label="Sr. No.">{(currentPage - 1) * itemsPerPage + index + 1}</td>
                      {activeDisplayColumns.map(column => (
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
              <Pagination count={Math.ceil(sortedInventory.length / itemsPerPage)} page={currentPage} onChange={handlePageChange} />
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
                <input
                  className="w-full rounded border border-gray-300 py-1.5 pl-8 pr-2 text-sm"
                  placeholder="Search..."
                  value={filterSearchTerm}
                  onChange={(e) => setFilterSearchTerm(e.target.value)}
                />
              </div>
            </div>
            <hr />
            <ul className="filter-menu-list p-2">
              <li className="filter-menu-list-item-dense mb-1 flex items-center gap-2">
                <input
                  type="checkbox"
                  ref={(el) => {
                    if (el) el.indeterminate = isAnyVisibleSelected && !areAllVisibleSelected;
                  }}
                  checked={areAllVisibleSelected}
                  onChange={handleSelectAllVisible}
                />
                <span className="text-sm">Select All (Visible)</span>
              </li>
              {displayedFilterOptions.map((option) => (
                <li key={option} className="filter-menu-list-item flex items-center gap-2 py-0.5">
                  <input
                    type="checkbox"
                    checked={tempFilterValues.includes(option)}
                    onChange={() => handleTempFilterChange(option)}
                  />
                  <span className="text-sm">{option || 'N/A'}</span>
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
        title={isEditMode ? 'Update Inventory Item' : 'Add New Item'}
        footer={
          <>
            <button type="button" onClick={() => setDialogOpen(false)} className="rounded border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">Cancel</button>
            <button type="button" onClick={handleSaveItem} className="rounded bg-[#D32F2F] px-4 py-2 text-sm font-medium text-white hover:bg-[#B71C1C]">{isEditMode ? 'Save Changes' : 'Add Item'}</button>
          </>
        }
      >
        <div className="dialog-content-grid grid gap-4 sm:grid-cols-2">
          {allFormFields.map((field) => {
            const isCpuField = field.group === 'cpu' && !['CPU', 'Laptop'].includes(currentItemData.componentType);
            if (isCpuField) return null;
            const isAssignedToDisabled = field.id === 'assignedTo' && currentItemData.status !== 'Assigned';
            if (field.type === 'select_component') {
              return (
                <label key={field.id} className="block text-sm font-medium text-gray-700 sm:col-span-2">
                  {field.label} *
                  <select name={field.id} required className={fieldClass} value={currentItemData[field.id] || ''} onChange={handleFormChange}>
                    <option value="" disabled>Select a type...</option>
                    {componentTypes.map((type) => <option key={type._id} value={type.name}>{type.name}</option>)}
                  </select>
                </label>
              );
            }
            if (field.type === 'select') {
              return (
                <label key={field.id} className="block text-sm font-medium text-gray-700">
                  {field.label}
                  <select name={field.id} className={fieldClass} value={currentItemData[field.id] || ''} onChange={handleFormChange}>
                    {field.options.map((opt) => <option key={opt} value={opt}>{opt}</option>)}
                  </select>
                </label>
              );
            }
            if (field.type === 'select_user') {
              return (
                <label key={field.id} className="block text-sm font-medium text-gray-700">
                  {field.label}
                  <select name={field.id} disabled={isAssignedToDisabled} className={fieldClass} value={currentItemData[field.id] || ''} onChange={handleFormChange}>
                    <option value="">None</option>
                    {users.map((u) => <option key={u._id} value={u.name}>{u.name}</option>)}
                  </select>
                </label>
              );
            }
            if (field.type === 'checkbox') {
              return (
                <label key={field.id} className="dialog-checkbox flex items-center gap-2 text-sm">
                  <input type="checkbox" name={field.id} checked={!!currentItemData[field.id]} onChange={handleFormChange} />
                  {field.label}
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
        <p className="text-sm">Delete &quot;{itemToDelete?.componentType} - {itemToDelete?.serialNumber}&quot;?</p>
      </Modal>

      <Modal
        open={bulkUpdateDialogOpen}
        onClose={() => setBulkUpdateDialogOpen(false)}
        title="Bulk Update Items"
        footer={
          <>
            <button type="button" onClick={() => setBulkUpdateDialogOpen(false)} className="rounded border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">Cancel</button>
            <button type="button" onClick={handleExecuteBulkUpdate} disabled={!bulkUpdateData.field} className="rounded bg-[#D32F2F] px-4 py-2 text-sm font-medium text-white hover:bg-[#B71C1C] disabled:opacity-50">Apply Changes</button>
          </>
        }
      >
        <p className="mb-4 text-sm">Update a field for all <strong>{selectedItems.length}</strong> selected items.</p>
        <div className="bulk-update-dialog-content space-y-3">
          <label className="block text-sm font-medium text-gray-700">
            Field to Update
            <select className={fieldClass} value={bulkUpdateData.field} onChange={handleBulkUpdateFieldChange}>
              <option value="" disabled>Select a field...</option>
              {bulkUpdateableFields.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
            </select>
          </label>
          {bulkUpdateData.field && (() => {
            const fieldConfig = bulkUpdateableFields.find((f) => f.id === bulkUpdateData.field);
            if (fieldConfig.type === 'select') {
              return (
                <label className="block text-sm font-medium text-gray-700">
                  New Value
                  <select className={fieldClass} value={bulkUpdateData.value} onChange={handleBulkUpdateValueChange}>
                    {fieldConfig.options.map((opt) => <option key={opt} value={opt}>{opt}</option>)}
                  </select>
                </label>
              );
            }
            if (fieldConfig.type === 'date') {
              return (
                <label className="block text-sm font-medium text-gray-700">
                  New Value
                  <input type="date" className={fieldClass} value={bulkUpdateData.value} onChange={handleBulkUpdateValueChange} />
                </label>
              );
            }
            if (fieldConfig.type === 'boolean') {
              return (
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={!!bulkUpdateData.value} onChange={handleBulkUpdateValueChange} />
                  {fieldConfig.label}
                </label>
              );
            }
            return (
              <label className="block text-sm font-medium text-gray-700">
                New Value
                <input type={fieldConfig.type || 'text'} className={fieldClass} value={bulkUpdateData.value} onChange={handleBulkUpdateValueChange} />
              </label>
            );
          })()}
        </div>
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

export default InventoryPage;