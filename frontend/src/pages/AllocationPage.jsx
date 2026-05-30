import React, { useState, useEffect, useMemo, useRef } from 'react';
import api from '@/services/api';
import { useViewportTableRows } from '@/hooks/useViewportTableRows';
import {
  Search, Plus, Trash2, Pencil, User, Monitor, StickyNote, Upload, CheckSquare,
} from 'lucide-react';
import Spinner from '@/components/ui/Spinner';
import Banner from '@/components/ui/Banner';
import Modal from '@/components/ui/Modal';
import Toast from '@/components/ui/Toast';
import Pagination from '@/components/ui/Pagination';

const fieldClass =
  'w-full rounded border border-gray-300 px-3 py-2 text-sm focus:border-[#D32F2F] focus:outline-none focus:ring-1 focus:ring-[#D32F2F]';
import "../styles/AllocationPage.css";
import "../styles/InventoryPage.css";
import ListPageHero from '@/components/ListPageHero';

const bulkUpdateableFields = [
  { id: 'seatNo', label: 'Seat No' },
  { id: 'remark', label: 'Remark' },
  { id: 'role', label: 'Role' },
];


// --- Mappings and Configs (No Changes Needed Here) ---
const fieldMapping = {
  'Seat No': 'seatNo',
  'Monitor make': 'monitorMake',
  'Monitor Serial No': 'monitorSerialNo',
  'Monitor 2 make': 'monitorMake2',
  'Monitor 2 Serial No': 'monitorSerialNo2',
  'Keyboard make': 'keyboardMake',
  'KB Serial No': 'kbSerialNo',
  'Mouse make': 'mouseMake',
  'Mouse Serial No': 'mouseSerialNo',
  'UPS make': 'upsMake',
  'UPS Serial No': 'upsSerialNo',
  'CPU Box': 'cpuBox',
  'CPU Serial No': 'cpuSerialNo',
  'Processor': 'processor',
  'GPU': 'gpu',
  'RAM': 'ram',
  'HDD': 'hdd',
  'Pen Tab make': 'penTabMake',
  'Pen Tab S/N': 'penTabSn',
  'Headphone make': 'headphoneMake',
  'Headphone S/N': 'headphoneSn',
  'Laptop make': 'laptopMake',
  'Laptop Serial No': 'laptopSerialNo',
  'Remark': 'remark',
  'Role': 'role',
  'Employee Name': 'employeeName'
};
const reverseFieldMapping = Object.fromEntries(Object.entries(fieldMapping).map(([key, value]) => [value, key]));
const formColumns = Object.keys(fieldMapping).map(key => ({ id: key, label: key }));
const initialFormState = formColumns.reduce((acc, col) => ({ ...acc, [col.id]: '' }), {});
const simplifiedDisplayConfig = [
    { id: 'srNo', label: 'Sr. No.' }, { id: 'employeeName', label: 'Employee Name' }, { id: 'role', label: 'Role' }, 
    { label: 'Monitor', makeField: 'monitorMake', snField: 'monitorSerialNo' },
    { label: 'Monitor 2', makeField: 'monitorMake2', snField: 'monitorSerialNo2' },
    { label: 'CPU', makeField: 'cpuBox', snField: 'cpuSerialNo' }, { label: 'Keyboard', makeField: 'keyboardMake', snField: 'kbSerialNo' },
    { label: 'Mouse', makeField: 'mouseMake', snField: 'mouseSerialNo' }, { label: 'UPS', makeField: 'upsMake', snField: 'upsSerialNo' },
    { label: 'Headphone', makeField: 'headphoneMake', snField: 'headphoneSn' }, { label: 'Laptop', makeField: 'laptopMake', snField: 'laptopSerialNo' },
    { label: 'Pen Tab', makeField: 'penTabMake', snField: 'penTabSn' },
];

const ALLOCATION_SERIAL_API_FIELDS = [
  'monitorSerialNo', 'monitorSerialNo2', 'kbSerialNo', 'mouseSerialNo', 'upsSerialNo',
  'cpuSerialNo', 'penTabSn', 'headphoneSn', 'laptopSerialNo',
];

const normalizeSerial = (sn) => String(sn || '').trim().toLowerCase();

const isValidInventorySerial = (sn) => {
  const s = String(sn || '').trim();
  return s.length > 0 && s !== '0' && s.toLowerCase() !== 'n/a';
};

const collectSerialsFromAllocationRecord = (record, excludeId = null) => {
  const set = new Set();
  if (!record) return set;
  if (excludeId && record._id === excludeId) return set;
  for (const field of ALLOCATION_SERIAL_API_FIELDS) {
    const sn = record[field];
    if (isValidInventorySerial(sn)) {
      set.add(normalizeSerial(sn));
    }
  }
  return set;
};

const componentFormConfig = [
    { name: 'Laptop', inventoryType: 'Laptop', fieldsToUpdate: { brand: 'Laptop make', serialNumber: 'Laptop Serial No' } },
    { name: 'Monitor', inventoryType: 'Monitor', fieldsToUpdate: { brand: 'Monitor make', serialNumber: 'Monitor Serial No' } },
    { name: 'Monitor 2', inventoryType: 'Monitor', fieldsToUpdate: { brand: 'Monitor 2 make', serialNumber: 'Monitor 2 Serial No' } },
    { name: 'CPU', inventoryType: 'CPU', fieldsToUpdate: { brand: 'CPU Box', serialNumber: 'CPU Serial No', 'specifications.processor': 'Processor', 'specifications.graphicCard': 'GPU', 'specifications.ram': 'RAM', 'specifications.storage': 'HDD' } },
    { name: 'Keyboard', inventoryType: 'Keyboard', fieldsToUpdate: { brand: 'Keyboard make', serialNumber: 'KB Serial No' } },
    { name: 'Mouse', inventoryType: 'Mouse', fieldsToUpdate: { brand: 'Mouse make', serialNumber: 'Mouse Serial No' } },
    { name: 'UPS', inventoryType: 'UPS', fieldsToUpdate: { brand: 'UPS make', serialNumber: 'UPS Serial No' } },
    { name: 'Pen Tab', inventoryType: 'Pen Tab', fieldsToUpdate: { brand: 'Pen Tab make', serialNumber: 'Pen Tab S/N' } },
    { name: 'Headphone', inventoryType: 'Headphone', fieldsToUpdate: { brand: 'Headphone make', serialNumber: 'Headphone S/N' } }
];

const toApiPayload = (formData) => {
  const payload = {};
  for (const [key, value] of Object.entries(formData)) {
    const apiKey = fieldMapping[key];
    if (apiKey) { payload[apiKey] = value; } else { payload[key] = value; }
  }
  return payload;
};
const fromApiRecord = (record) => {
  const formData = {};
  for (const [key, value] of Object.entries(record)) {
    const formKey = reverseFieldMapping[key];
    if (formKey) { formData[formKey] = value; } else { formData[key] = value; }
  }
  return formData;
};

function AllocationPage() {
    const [allRecords, setAllRecords] = useState([]);
    const [filteredRecords, setFilteredRecords] = useState([]);
    const [users, setUsers] = useState([]);
    const [inventory, setInventory] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [searchTerm, setSearchTerm] = useState('');
    const [currentPage, setCurrentPage] = useState(1);
    const recordsPerPage = useViewportTableRows({ min: 8, max: 14, fallback: 10 });
    const [dialogOpen, setDialogOpen] = useState(false);
    const [isEditMode, setIsEditMode] = useState(false);
    const [currentAllocationData, setCurrentAllocationData] = useState(initialFormState);
    const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
    const [recordToDelete, setRecordToDelete] = useState(null);
    const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' });
    const [isDialogLoading, setIsDialogLoading] = useState(false);
    const [initialDialogData, setInitialDialogData] = useState(null);
    const [importing, setImporting] = useState(false);
    const [importResult, setImportResult] = useState(null);
    const fileInputRef = useRef(null);
    const [selectedItems, setSelectedItems] = useState([]);
    const [isSelectionModeActive, setIsSelectionModeActive] = useState(false);
    const [bulkDeleteConfirmOpen, setBulkDeleteConfirmOpen] = useState(false);
    const [bulkUpdateDialogOpen, setBulkUpdateDialogOpen] = useState(false);
    const [bulkUpdateData, setBulkUpdateData] = useState({ field: '', value: '' });
    const [updateConfirmOpen, setUpdateConfirmOpen] = useState(false);

    const serialsInUseByOthers = useMemo(() => {
        const set = new Set();
        const excludeId = currentAllocationData._id || null;
        for (const record of allRecords) {
            collectSerialsFromAllocationRecord(record, excludeId).forEach((sn) => set.add(sn));
        }
        return set;
    }, [allRecords, currentAllocationData._id]);

    const userIdsWithAllocation = useMemo(
        () => new Set(allRecords.map((r) => String(r.user))),
        [allRecords],
    );

    const employeesForNewAllocation = useMemo(
        () => users.filter((u) => !userIdsWithAllocation.has(String(u._id))),
        [users, userIdsWithAllocation],
    );

    useEffect(() => {
        const fetchInitialData = async () => {
            setLoading(true);
            try {
                await api.post('/allocations/reconcile-inventory').catch(() => {});
                const [allocationsRes, usersRes, inventoryRes] = await Promise.all([
                    api.get('/allocations'),
                    api.get('/users'),
                    api.get('/inventory')
                ]);
                setAllRecords(allocationsRes.data);
                setFilteredRecords(allocationsRes.data);
                setUsers(usersRes.data);
                setInventory(inventoryRes.data);
                setError('');
            } catch (err) {
                console.error('Failed to fetch initial data:', err);
                setError('Could not load page data. Please check the console and try again.');
            } finally {
                setLoading(false);
            }
        };
        fetchInitialData();
    }, []);

    useEffect(() => {
        const lowercasedTerm = searchTerm.toLowerCase();
        const results = allRecords.filter((record) =>
            Object.values(record).some(value => String(value).toLowerCase().includes(lowercasedTerm))
        );
        setFilteredRecords(results);
        setCurrentPage(1);
    }, [searchTerm, allRecords]);

    useEffect(() => {
        const handleKeyDown = (event) => {
            if (event.ctrlKey && event.key.toLowerCase() === 'b') {
                event.preventDefault();
                setIsSelectionModeActive((prev) => {
                    if (prev) setSelectedItems([]);
                    return !prev;
                });
            }
            if (event.key === 'Escape' && isSelectionModeActive) {
                setIsSelectionModeActive(false);
                setSelectedItems([]);
            }
        };
        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [isSelectionModeActive]);

    const refreshAllocations = async () => {
        await api.post('/allocations/reconcile-inventory').catch(() => {});
        const [allocationsRes, inventoryRes] = await Promise.all([
            api.get('/allocations'),
            api.get('/inventory'),
        ]);
        setAllRecords(allocationsRes.data);
        setInventory(inventoryRes.data);
    };
    
    // All handler functions are unchanged...
    const handleOpenAllocationDialog = async (record = null) => {
        setIsDialogLoading(true);
        setDialogOpen(true);
        try {
            const inventoryRes = await api.get('/inventory');
            setInventory(inventoryRes.data);

            if (record) {
                setIsEditMode(true);
                const formData = fromApiRecord(record);
                setCurrentAllocationData({ ...initialFormState, ...formData });
                setInitialDialogData({ ...initialFormState, ...formData });
            } else {
                setIsEditMode(false);
                setCurrentAllocationData(initialFormState);
                setInitialDialogData(initialFormState);
            }
        } catch (err) {
            console.error("Failed to fetch latest inventory for dialog:", err);
            setSnackbar({ open: true, message: 'Could not load latest inventory data.', severity: 'error' });
            setDialogOpen(false);
        } finally {
            setIsDialogLoading(false);
        }
    };
    const handleOpenAddDialog = () => handleOpenAllocationDialog(null);
    const handleOpenEditDialog = (record) => {
        if (isSelectionModeActive) return;
        handleOpenAllocationDialog(record);
    };
    const handleOpenDeleteConfirm = (record) => { setRecordToDelete(record); setDeleteConfirmOpen(true); };

    const handleRowClick = (record) => {
        if (isSelectionModeActive) {
            handleSelectOne(record._id);
            return;
        }
        handleOpenEditDialog(record);
    };

    const handleSelectAll = (event) => {
        if (event.target.checked) {
            setSelectedItems(currentRecords.map((r) => r._id));
        } else {
            setSelectedItems([]);
        }
    };

    const handleSelectAllFiltered = () => {
        setSelectedItems(filteredRecords.map((r) => r._id));
    };

    const handleSelectOne = (id) => {
        setSelectedItems((prev) =>
            prev.includes(id) ? prev.filter((itemId) => itemId !== id) : [...prev, id]
        );
    };

    const toggleSelectionMode = () => {
        setIsSelectionModeActive((prev) => {
            if (prev) setSelectedItems([]);
            return !prev;
        });
    };

    const handleBulkUpdateFieldChange = (e) => {
        setBulkUpdateData({ field: e.target.value, value: '' });
    };

    const handleBulkUpdateValueChange = (e) => {
        setBulkUpdateData({ ...bulkUpdateData, value: e.target.value });
    };

    const handleExecuteBulkUpdate = async () => {
        if (!bulkUpdateData.field) {
            setSnackbar({ open: true, message: 'Please select a field to update.', severity: 'error' });
            return;
        }
        setLoading(true);
        try {
            await api.put('/allocations/bulk-update', {
                ids: selectedItems,
                field: bulkUpdateData.field,
                value: bulkUpdateData.value,
            });
            await refreshAllocations();
            setSnackbar({ open: true, message: `${selectedItems.length} allocation(s) updated.`, severity: 'success' });
            setBulkUpdateDialogOpen(false);
            setSelectedItems([]);
            setBulkUpdateData({ field: '', value: '' });
            setIsSelectionModeActive(false);
        } catch (err) {
            const msg = err.response?.data?.message || err.response?.data?.msg || 'Bulk update failed.';
            setSnackbar({ open: true, message: msg, severity: 'error' });
        } finally {
            setLoading(false);
        }
    };

    const handleExecuteBulkDelete = async () => {
        setLoading(true);
        try {
            const res = await api.post('/allocations/bulk-delete', { ids: selectedItems });
            await refreshAllocations();
            setSnackbar({
                open: true,
                message: res.data.message || `${selectedItems.length} allocation(s) deleted.`,
                severity: 'warning',
            });
            setSelectedItems([]);
            setIsSelectionModeActive(false);
        } catch (err) {
            const msg = err.response?.data?.message || err.response?.data?.msg || 'Bulk delete failed.';
            setSnackbar({ open: true, message: msg, severity: 'error' });
        } finally {
            setBulkDeleteConfirmOpen(false);
            setLoading(false);
        }
    };

    const handleSaveClick = () => {
        if (isEditMode) {
            setUpdateConfirmOpen(true);
            return;
        }
        handleSaveAllocation();
    };

    const handleConfirmUpdate = async () => {
        setUpdateConfirmOpen(false);
        await handleSaveAllocation();
    };
    const handleFormChange = (event) => {
        const { name, value } = event.target;
        if (name === 'Employee Name') {
            const selectedUser = users.find(u => u.name === value);
            setCurrentAllocationData({ ...currentAllocationData, 'Employee Name': selectedUser?.name || '', 'Role': selectedUser?.role || '' });
        } else {
            setCurrentAllocationData({ ...currentAllocationData, [name]: value });
        }
    };
    const getNestedValue = (obj, path) => path.split('.').reduce((o, k) => (o && o[k] !== undefined) ? o[k] : '', obj);
    const handleComponentChange = (inventoryItemId, componentConfig) => {
        const selectedItem = inventory.find(item => item._id === inventoryItemId);
        let updatedFields = {};
        for (const formKey of Object.values(componentConfig.fieldsToUpdate)) {
            updatedFields[formKey] = '';
        }
        if (selectedItem) {
            for (const [inventoryKey, formKey] of Object.entries(componentConfig.fieldsToUpdate)) {
                updatedFields[formKey] = getNestedValue(selectedItem, inventoryKey);
            }
        }
        setCurrentAllocationData(prevData => ({ ...prevData, ...updatedFields }));
    };
    const handleSaveAllocation = async () => {
        setLoading(true);
        try {
            const selectedUser = users.find(u => u.name === currentAllocationData['Employee Name']);
            if (!selectedUser) {
                setSnackbar({ open: true, message: 'Invalid or no user selected.', severity: 'error' });
                setLoading(false);
                return;
            }
            if (!isEditMode && userIdsWithAllocation.has(String(selectedUser._id))) {
                setSnackbar({
                    open: true,
                    message: 'This employee already has an allocation. Click their row in the table to edit it.',
                    severity: 'error',
                });
                setLoading(false);
                return;
            }
            let payload = toApiPayload(currentAllocationData);
            payload.user = selectedUser._id;
            payload.employeeId = selectedUser.employeeId; 
            if (!isEditMode) { delete payload._id; }
            isEditMode
                ? await api.put(`/allocations/${payload._id}`, payload)
                : await api.post('/allocations', payload);
            await refreshAllocations();
            setSnackbar({ open: true, message: `Allocation ${isEditMode ? 'updated' : 'added'} successfully!`, severity: 'success' });
            setDialogOpen(false);
        } catch (err) {
            console.error("Detailed error saving allocation:", err);
            let errorMessage = `Failed to ${isEditMode ? 'update' : 'add'} allocation.`;
            if (err.response) {
                const serverMessage = err.response.data?.message || err.response.data?.error || `Server responded with status ${err.response.status}`;
                errorMessage = `Error: ${serverMessage}`;
            } else if (err.request) {
                errorMessage = "Could not connect to the server. Please check the network.";
            }
            setSnackbar({ open: true, message: errorMessage, severity: 'error' });
        } finally {
            setLoading(false);
        }
    };
    const handleImportClick = () => fileInputRef.current?.click();

    const handleFileChange = async (event) => {
        const file = event.target.files?.[0];
        if (!file) return;

        const formData = new FormData();
        formData.append('file', file);
        setImporting(true);
        try {
            const res = await api.post('/allocations/import', formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
            const allocationsRes = await api.get('/allocations');
            const inventoryRes = await api.get('/inventory');
            setAllRecords(allocationsRes.data);
            setInventory(inventoryRes.data);
            setImportResult(res.data);

            const hasIssues = (res.data.skipped ?? 0) > 0 || (res.data.warnings?.length ?? 0) > 0;
            if (hasIssues) {
                setSnackbar({
                    open: true,
                    message: `${res.data.updated ?? 0} updated, ${res.data.skipped ?? 0} skipped. See import details.`,
                    severity: (res.data.updated ?? 0) > 0 ? 'warning' : 'error',
                });
            } else {
                setSnackbar({
                    open: true,
                    message: res.data.message || `Import complete. ${res.data.updated ?? 0} allocation(s) updated.`,
                    severity: 'success',
                });
            }
        } catch (err) {
            const serverMessage = err.response?.data?.message || err.response?.data?.msg;
            setSnackbar({
                open: true,
                message: `Import failed: ${serverMessage || 'Please check the file format and column headers.'}`,
                severity: 'error',
            });
        } finally {
            setImporting(false);
            event.target.value = '';
        }
    };

    const handleDeleteAllocation = async () => {
        if (!recordToDelete) return;
        setLoading(true);
        try {
            const res = await api.delete(`/allocations/${recordToDelete._id}`);
            await refreshAllocations();
            setSnackbar({
                open: true,
                message: res.data?.message || 'Allocation deleted. User account was not affected.',
                severity: 'warning',
            });
        } catch (err) {
            console.error("Detailed error deleting allocation:", err);
            let errorMessage = 'Failed to delete allocation.';
            if (err.response) {
                const serverMessage = err.response.data?.message || err.response.data?.error || `Server responded with status ${err.response.status}`;
                errorMessage = `Error: ${serverMessage}`;
            } else if (err.request) {
                errorMessage = "Could not connect to the server. Please check the network.";
            }
            setSnackbar({ open: true, message: errorMessage, severity: 'error' });
        } finally {
            setDeleteConfirmOpen(false);
            setRecordToDelete(null);
            setLoading(false);
        }
    };
    
    // ===================================================================
    // === THE FIX: This function was modified to simplify the display ===
    // ===================================================================
    const getComponentDisplayValue = (record, col) => {
        const make = record[col.makeField];
        // The serial number is no longer displayed in the table to save space.
        // It is still available in the edit dialog.
        return make || 'N/A';
    }
    
    const indexOfLast = currentPage * recordsPerPage;
    const indexOfFirst = indexOfLast - recordsPerPage;
    const currentRecords = filteredRecords.slice(indexOfFirst, indexOfLast);
    const allCurrentPageSelected = currentRecords.length > 0
        && currentRecords.every((r) => selectedItems.includes(r._id));
    const showSelectAllFilteredBanner = isSelectionModeActive
        && allCurrentPageSelected
        && filteredRecords.length > currentRecords.length;

    if (error) return <div className="p-4"><Banner severity="error">{error}</Banner></div>;

    return (
        <>
            <div className="allocation-page-container">
                <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileChange}
                    style={{ display: 'none' }}
                    accept=".xlsx,.xls"
                />
                <div className="list-page">
                    <ListPageHero
                        overline="Asset Management"
                        titleAccent="Asset"
                        titleRest="Allocations"
                        stats={[
                            { label: `${filteredRecords.length} allocation${filteredRecords.length !== 1 ? 's' : ''}`, accent: true },
                        ]}
                        actions={(
                            <>
                                <button
                                    type="button"
                                    className="list-page-btn"
                                    onClick={handleImportClick}
                                    disabled={loading || importing}
                                    title="Upload Excel to update equipment details on existing allocations"
                                >
                                    <Upload className="h-4 w-4" aria-hidden />
                                    {importing ? 'Importing…' : 'Import Excel'}
                                </button>
                                <button type="button" className="list-page-btn list-page-btn--primary" onClick={handleOpenAddDialog}>
                                    <Plus className="h-4 w-4" aria-hidden /> New Allocation
                                </button>
                            </>
                        )}
                    />
                    <div className="list-page-filters allocation-filters-container">
                        <div className="filter-input-group">
                            <Search className="filter-icon h-4 w-4" aria-hidden />
                            <input type="text" className="filter-input has-icon" placeholder="Search allocations..."
                                value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
                        </div>
                        <button
                            type="button"
                            className={`list-page-btn ${isSelectionModeActive ? 'list-page-btn--primary' : ''}`}
                            onClick={toggleSelectionMode}
                            title="Toggle bulk selection (Ctrl+B)"
                        >
                            <CheckSquare className="h-4 w-4" aria-hidden />
                            {isSelectionModeActive ? 'Exit bulk mode' : 'Bulk select'}
                        </button>
                    </div>

                    {selectedItems.length > 0 ? (
                        <div className="bulk-actions-toolbar mx-4 mb-2 flex flex-col rounded-lg border border-red-200 bg-red-50">
                            <div className="bulk-actions-toolbar-content flex flex-wrap items-center gap-2 py-2">
                                <span className="bulk-actions-selected-count text-sm font-medium text-gray-800">
                                    {selectedItems.length} selected
                                </span>
                                <button
                                    type="button"
                                    className="list-page-btn"
                                    onClick={() => setBulkUpdateDialogOpen(true)}
                                    disabled={loading}
                                >
                                    Bulk update
                                </button>
                                <button
                                    type="button"
                                    className="list-page-btn text-red-700"
                                    onClick={() => setBulkDeleteConfirmOpen(true)}
                                    disabled={loading}
                                >
                                    <Trash2 className="h-4 w-4" aria-hidden />
                                    Delete selected
                                </button>
                                <button
                                    type="button"
                                    className="list-page-btn ml-auto"
                                    onClick={() => { setSelectedItems([]); setIsSelectionModeActive(false); }}
                                >
                                    Clear
                                </button>
                            </div>
                            {showSelectAllFilteredBanner ? (
                                <div className="bulk-actions-select-all-banner text-sm text-gray-700">
                                    All {currentRecords.length} on this page are selected.{' '}
                                    <button
                                        type="button"
                                        className="bulk-actions-select-all-link underline"
                                        onClick={handleSelectAllFiltered}
                                    >
                                        Select all {filteredRecords.length} matching allocations
                                    </button>
                                </div>
                            ) : null}
                        </div>
                    ) : null}
                    {loading && !dialogOpen ? (
                        <div className="allocation-page-feedback-wrapper">
                            <Spinner className="h-12 w-12" />
                            <p className="allocation-page-loading-text">Loading Allocations...</p>
                        </div>
                    ) : (
                        <div className="list-page-scroll-area scrollable-area">
                            <div className="allocation-table-container">
                                <table className="allocation-list-table">
                                    <thead>
                                        <tr>
                                            {isSelectionModeActive ? (
                                                <th className="w-10">
                                                    <input
                                                        type="checkbox"
                                                        checked={allCurrentPageSelected}
                                                        onChange={handleSelectAll}
                                                        aria-label="Select all on this page"
                                                    />
                                                </th>
                                            ) : null}
                                            {simplifiedDisplayConfig.map((col) => (<th key={col.label}>{col.label}</th>))}
                                            <th>Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {currentRecords.map((record, index) => (
                                            <tr
                                                key={record._id}
                                                onClick={() => handleRowClick(record)}
                                                className={`clickable-row${selectedItems.includes(record._id) ? ' selected-row' : ''}`}
                                            >
                                                {isSelectionModeActive ? (
                                                    <td data-label="Select" onClick={(e) => e.stopPropagation()}>
                                                        <input
                                                            type="checkbox"
                                                            checked={selectedItems.includes(record._id)}
                                                            onChange={() => handleSelectOne(record._id)}
                                                            aria-label={`Select ${record.employeeName}`}
                                                        />
                                                    </td>
                                                ) : null}
                                                {simplifiedDisplayConfig.map((col) => (
                                                    <td key={`${record._id}-${col.label}`} data-label={col.label}>
                                                        {col.id === 'srNo' ? indexOfFirst + index + 1 :
                                                            col.id ? record[col.id] || 'N/A' :
                                                                getComponentDisplayValue(record, col)}
                                                    </td>
                                                ))}
                                                <td data-label="Actions" className="actions-cell" onClick={(e) => e.stopPropagation()}>
                                                    <button type="button" className="action-btn edit" onClick={(e) => { e.stopPropagation(); handleOpenEditDialog(record);}} title="Edit Allocation"><Pencil className="h-4 w-4" aria-hidden /></button>
                                                    <button type="button" className="action-btn delete" onClick={(e) => { e.stopPropagation(); handleOpenDeleteConfirm(record); }} title="Delete Allocation"><Trash2 className="h-4 w-4" aria-hidden /></button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                            <div className="list-page-pagination">
                                <Pagination
                                  count={Math.ceil(filteredRecords.length / recordsPerPage)}
                                  page={currentPage}
                                  onChange={(e, value) => setCurrentPage(value)}
                                />
                            </div>
                        </div>
                    )}
                </div>
            </div>

            <Modal
              open={dialogOpen}
              onClose={() => !loading && !isDialogLoading && setDialogOpen(false)}
              title={isEditMode ? 'Update Allocation' : 'New Allocation'}
              wide
              footer={(
                <>
                  <button
                    type="button"
                    onClick={() => setDialogOpen(false)}
                    disabled={loading || isDialogLoading}
                    className="rounded border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveClick}
                    disabled={loading || isDialogLoading}
                    className="rounded bg-[#D32F2F] px-4 py-2 text-sm font-medium text-white hover:bg-[#B71C1C] disabled:opacity-50"
                  >
                    {isEditMode ? 'Save Changes' : 'Save Allocation'}
                  </button>
                </>
              )}
            >
              <div className="allocation-form-modal">
                <p className="allocation-form-modal-subtitle">
                  Assign or update IT equipment for an employee
                </p>
                {isDialogLoading ? (
                  <div className="allocation-dialog-loading">
                    <Spinner className="h-8 w-8" />
                  </div>
                ) : (
                  <>
                    <section className="allocation-dialog-section">
                      <div className="allocation-dialog-section-heading">
                        <User className="h-4 w-4" aria-hidden />
                        <span>Employee details</span>
                      </div>
                      <div className="allocation-dialog-employee-grid">
                        <label className="allocation-dialog-field allocation-dialog-field--full block text-sm font-medium text-gray-700">
                          Employee Name
                          <select
                            name="Employee Name"
                            className={`${fieldClass} mt-1`}
                            value={currentAllocationData['Employee Name'] || ''}
                            onChange={handleFormChange}
                          >
                            <option value="">Select employee</option>
                            {(isEditMode ? users : employeesForNewAllocation).map((u) => (
                              <option key={u._id} value={u.name}>{u.name}</option>
                            ))}
                          </select>
                        </label>
                        <label className="allocation-dialog-field block text-sm font-medium text-gray-700">
                          Role
                          <input name="Role" className={`${fieldClass} mt-1`} value={currentAllocationData['Role'] || ''} disabled />
                        </label>
                        <label className="allocation-dialog-field block text-sm font-medium text-gray-700">
                          Seat No
                          <input name="Seat No" className={`${fieldClass} mt-1`} value={currentAllocationData['Seat No'] || ''} onChange={handleFormChange} />
                        </label>
                      </div>
                    </section>

                    <section className="allocation-dialog-section">
                      <div className="allocation-dialog-section-heading">
                        <Monitor className="h-4 w-4" aria-hidden />
                        <span>Assigned components</span>
                      </div>
                      <div className="allocation-dialog-components-grid">
                        {componentFormConfig.map((comp) => {
                          const assignedSNField = comp.fieldsToUpdate.serialNumber;
                          const currentAssignedSN = currentAllocationData[assignedSNField];
                          const originalSN = initialDialogData ? initialDialogData[assignedSNField] : null;
                          const dropdownOptions = inventory.filter((item) => {
                            if (item.componentType !== comp.inventoryType) return false;
                            if (!isValidInventorySerial(item.serialNumber)) return false;
                            const wasOriginallyAssigned = originalSN
                              && normalizeSerial(item.serialNumber) === normalizeSerial(originalSN);
                            if (wasOriginallyAssigned) return true;
                            if (serialsInUseByOthers.has(normalizeSerial(item.serialNumber))) {
                              return false;
                            }
                            return item.status === 'Unassigned';
                          });
                          const currentlyAssignedItem = currentAssignedSN
                            ? inventory.find((item) => item.serialNumber === currentAssignedSN)
                            : null;
                          const selectedValue = currentlyAssignedItem ? currentlyAssignedItem._id : '';

                          return (
                            <label key={comp.name} className="allocation-dialog-field block text-sm font-medium text-gray-700">
                              {comp.name}
                              <select
                                className={`${fieldClass} mt-1`}
                                value={selectedValue}
                                onChange={(e) => handleComponentChange(e.target.value, comp)}
                              >
                                <option value="">Unassigned</option>
                                {dropdownOptions.map((item) => (
                                  <option key={item._id} value={item._id}>
                                    {`${item.brand} — ${item.serialNumber || 'N/A'}`}
                                  </option>
                                ))}
                              </select>
                            </label>
                          );
                        })}
                      </div>
                    </section>

                    <section className="allocation-dialog-section allocation-dialog-section--remark">
                      <div className="allocation-dialog-section-heading">
                        <StickyNote className="h-4 w-4" aria-hidden />
                        <span>Notes</span>
                      </div>
                      <label className="allocation-dialog-field allocation-dialog-field--full block text-sm font-medium text-gray-700">
                        Remark
                        <textarea
                          name="Remark"
                          rows={3}
                          placeholder="Optional notes about this allocation…"
                          className={`${fieldClass} mt-1`}
                          value={currentAllocationData['Remark'] || ''}
                          onChange={handleFormChange}
                        />
                      </label>
                    </section>
                  </>
                )}
              </div>
            </Modal>

            <Modal
              open={updateConfirmOpen}
              onClose={() => setUpdateConfirmOpen(false)}
              title="Confirm allocation update"
              footer={(
                <>
                  <button type="button" onClick={() => setUpdateConfirmOpen(false)} className="rounded border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">Cancel</button>
                  <button type="button" onClick={handleConfirmUpdate} disabled={loading} className="rounded bg-[#D32F2F] px-4 py-2 text-sm font-medium text-white hover:bg-[#B71C1C] disabled:opacity-50">Update allocation</button>
                </>
              )}
            >
              <div className="space-y-3 text-sm text-gray-700">
                <p>
                  Update equipment assignment for <strong>{currentAllocationData['Employee Name']}</strong>?
                </p>
                <p className="rounded-md border border-blue-100 bg-blue-50 px-3 py-2 text-blue-900">
                  The employee&apos;s user account will <strong>not</strong> be changed or deleted—only this allocation record and linked inventory status.
                </p>
              </div>
            </Modal>

            <Modal
              open={deleteConfirmOpen}
              onClose={() => setDeleteConfirmOpen(false)}
              title="Delete allocation"
              footer={
                <>
                  <button type="button" onClick={() => setDeleteConfirmOpen(false)} className="rounded border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">Cancel</button>
                  <button type="button" onClick={handleDeleteAllocation} disabled={loading} className="rounded bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50">Delete allocation</button>
                </>
              }
            >
              <div className="space-y-3 text-sm text-gray-700">
                <p>
                  Delete the allocation for <strong>{recordToDelete?.employeeName}</strong>?
                </p>
                <ul className="list-disc space-y-1 pl-5">
                  <li>Assigned equipment will be returned to inventory as unassigned.</li>
                  <li>The employee&apos;s <strong>user account will remain</strong> in the system.</li>
                </ul>
              </div>
            </Modal>

            <Modal
              open={bulkDeleteConfirmOpen}
              onClose={() => setBulkDeleteConfirmOpen(false)}
              title="Delete selected allocations"
              footer={(
                <>
                  <button type="button" onClick={() => setBulkDeleteConfirmOpen(false)} className="rounded border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">Cancel</button>
                  <button type="button" onClick={handleExecuteBulkDelete} disabled={loading} className="rounded bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50">Delete {selectedItems.length} allocation(s)</button>
                </>
              )}
            >
              <div className="space-y-3 text-sm text-gray-700">
                <p>
                  Delete <strong>{selectedItems.length}</strong> selected allocation(s)?
                </p>
                <ul className="list-disc space-y-1 pl-5">
                  <li>Equipment from these allocations will return to inventory.</li>
                  <li><strong>No user accounts</strong> will be deleted.</li>
                </ul>
              </div>
            </Modal>

            <Modal
              open={bulkUpdateDialogOpen}
              onClose={() => setBulkUpdateDialogOpen(false)}
              title="Bulk update allocations"
              footer={(
                <>
                  <button type="button" onClick={() => setBulkUpdateDialogOpen(false)} className="rounded border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">Cancel</button>
                  <button type="button" onClick={handleExecuteBulkUpdate} disabled={!bulkUpdateData.field || loading} className="rounded bg-[#D32F2F] px-4 py-2 text-sm font-medium text-white hover:bg-[#B71C1C] disabled:opacity-50">Apply to {selectedItems.length} allocation(s)</button>
                </>
              )}
            >
              <p className="mb-4 text-sm text-gray-700">
                Update a field for all <strong>{selectedItems.length}</strong> selected allocations.
              </p>
              <div className="space-y-3">
                <label className="block text-sm font-medium text-gray-700">
                  Field
                  <select className={`${fieldClass} mt-1`} value={bulkUpdateData.field} onChange={handleBulkUpdateFieldChange}>
                    <option value="">Select field</option>
                    {bulkUpdateableFields.map((f) => (
                      <option key={f.id} value={f.id}>{f.label}</option>
                    ))}
                  </select>
                </label>
                {bulkUpdateData.field ? (
                  <label className="block text-sm font-medium text-gray-700">
                    New value
                    <input
                      className={`${fieldClass} mt-1`}
                      value={bulkUpdateData.value}
                      onChange={handleBulkUpdateValueChange}
                    />
                  </label>
                ) : null}
              </div>
            </Modal>

            <Modal
              open={Boolean(importResult)}
              onClose={() => setImportResult(null)}
              title="Excel import results"
              wide
              footer={(
                <button
                  type="button"
                  onClick={() => setImportResult(null)}
                  className="rounded bg-[#D32F2F] px-4 py-2 text-sm font-medium text-white hover:bg-[#B71C1C]"
                >
                  Close
                </button>
              )}
            >
              {importResult ? (
                <div className="import-result-panel space-y-4 text-sm text-gray-800">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-3">
                      <p className="text-xs font-medium uppercase tracking-wide text-green-700">Updated</p>
                      <p className="mt-1 text-2xl font-semibold text-green-900">{importResult.updated ?? 0}</p>
                    </div>
                    <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3">
                      <p className="text-xs font-medium uppercase tracking-wide text-amber-700">Skipped</p>
                      <p className="mt-1 text-2xl font-semibold text-amber-900">{importResult.skipped ?? 0}</p>
                    </div>
                    {(importResult.blankRows ?? 0) > 0 ? (
                      <div className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3">
                        <p className="text-xs font-medium uppercase tracking-wide text-gray-600">Blank rows ignored</p>
                        <p className="mt-1 text-2xl font-semibold text-gray-900">{importResult.blankRows}</p>
                      </div>
                    ) : null}
                  </div>

                  {importResult.stats ? (
                    <p className="text-sm text-gray-600">
                      Allocations in database: <strong>{importResult.stats.allocationsInDb}</strong>
                      {' · '}
                      IT systems assigned (with employee): <strong>{importResult.stats.itSystemsAssignedWithEmployee}</strong>
                      {importResult.reconcile?.orphansFixed > 0 ? (
                        <> · Fixed <strong>{importResult.reconcile.orphansFixed}</strong> orphan Assigned record(s)</>
                      ) : null}
                      {importResult.dedupe?.systemsRemoved > 0 ? (
                        <> · Removed <strong>{importResult.dedupe.systemsRemoved}</strong> duplicate IT system(s)</>
                      ) : null}
                      {importResult.dedupe?.namesFixed?.length > 0 ? (
                        <> · Merged duplicates for: {importResult.dedupe.namesFixed.join(', ')}</>
                      ) : null}
                    </p>
                  ) : null}

                  {importResult.skipSummary && Object.keys(importResult.skipSummary).length > 0 ? (
                    <div>
                      <h3 className="mb-2 font-semibold text-gray-900">Why rows were skipped</h3>
                      <ul className="list-disc space-y-1 pl-5 text-gray-700">
                        {Object.entries(importResult.skipSummary).map(([reason, count]) => (
                          <li key={reason}>
                            <span className="font-medium">{count}</span>
                            {' '}
                            {reason}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {(importResult.skippedDetails?.length ?? 0) > 0 ? (
                    <div>
                      <h3 className="mb-2 font-semibold text-gray-900">Skipped rows</h3>
                      <div className="max-h-64 overflow-auto rounded border border-gray-200">
                        <table className="w-full min-w-[32rem] text-left text-xs">
                          <thead className="sticky top-0 bg-gray-100 text-gray-700">
                            <tr>
                              <th className="px-3 py-2 font-semibold">Row</th>
                              <th className="px-3 py-2 font-semibold">Employee Code</th>
                              <th className="px-3 py-2 font-semibold">Employee Name</th>
                              <th className="px-3 py-2 font-semibold">Reason</th>
                            </tr>
                          </thead>
                          <tbody>
                            {importResult.skippedDetails.map((item, idx) => (
                              <tr key={`skip-${item.row}-${idx}`} className="border-t border-gray-100">
                                <td className="px-3 py-2">{item.row}</td>
                                <td className="px-3 py-2">{item.employeeCode || '—'}</td>
                                <td className="px-3 py-2">{item.employeeName || '—'}</td>
                                <td className="px-3 py-2 text-amber-900">{item.reason}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ) : null}

                  {(importResult.warnings?.length ?? 0) > 0 ? (
                    <div>
                      <h3 className="mb-2 font-semibold text-gray-900">Notes</h3>
                      <ul className="max-h-32 list-disc space-y-1 overflow-auto pl-5 text-gray-600">
                        {importResult.warnings.map((w) => (
                          <li key={`${w.row}-${w.reason}`}>
                            Row {w.row}: {w.reason}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </Modal>

            <Toast
              open={snackbar.open}
              message={snackbar.message}
              severity={snackbar.severity}
              onClose={() => setSnackbar({ ...snackbar, open: false })}
            />
        </>
    );
}

export default AllocationPage;