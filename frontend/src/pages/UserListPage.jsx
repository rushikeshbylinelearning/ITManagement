import React, { useState, useEffect, useMemo } from 'react';
import api, { addUser, deleteUser, updateUser } from '@/services/api';
import { socket } from '@/services/socket';
import { useViewportTableRows } from '@/hooks/useViewportTableRows';
import '../styles/UserListPage.css';
import '../styles/InventoryPage.css';
import ListPageHero from '@/components/ListPageHero';

import {
  Plus, Trash2, Pencil, Search, User, ClipboardList, Ticket, CheckSquare,
} from 'lucide-react';

const bulkUpdateableFields = [
  { id: 'role', label: 'Role' },
  { id: 'domain', label: 'Domain / Department' },
  { id: 'seatNumber', label: 'Seat Number' },
];
import Spinner from '@/components/ui/Spinner';
import Banner from '@/components/ui/Banner';
import Modal from '@/components/ui/Modal';
import Toast from '@/components/ui/Toast';
import Pagination from '@/components/ui/Pagination';

const fieldClass =
  'mt-2 w-full rounded border border-gray-300 px-3 py-2 text-sm text-black focus:border-[#D32F2F] focus:outline-none focus:ring-1 focus:ring-[#D32F2F]';

// --- User Snapshot Modal Component ---
const UserSnapshotModal = ({ isOpen, onClose, user }) => {
  const [details, setDetails] = useState({ allocations: [], ticketStats: null });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen || !user) {
      return;
    }

    const fetchUserDetails = async () => {
      setLoading(true);
      setError('');
      try {
        // Fetch allocations and ticket stats in parallel for efficiency
        const [allocationsRes, ticketsRes] = await Promise.all([
          api.get(`/allocations/user/${user._id}`),
          api.get(`/tickets/user-stats/${user._id}`) // Assumes an endpoint that returns { total, open, closed }
        ]);
        setDetails({
          allocations: allocationsRes.data,
          ticketStats: ticketsRes.data
        });
      } catch (err) {
        console.error("Failed to fetch user snapshot details:", err);
        setError("Could not load additional user details. Please try again.");
      } finally {
        setLoading(false);
      }
    };

    fetchUserDetails();
  }, [isOpen, user]);

  if (!isOpen || !user) return null;

  const joinedDate = user.createdAt
    ? new Date(user.createdAt).toLocaleDateString(undefined, {
      year: 'numeric', month: 'short', day: 'numeric',
    })
    : 'N/A';

  const profileFields = [
    { label: 'Email', value: user.email },
    { label: 'Employee ID', value: user.employeeId },
    { label: 'Domain / Dept', value: user.domain },
    { label: 'Seat Number', value: user.seatNumber },
    { label: 'Joined On', value: joinedDate },
  ];

  return (
    <div className="snapshot-modal-backdrop" onClick={onClose}>
      <div className="snapshot-modal-container" onClick={e => e.stopPropagation()}>
        <div className="snapshot-modal-header">
          <div className="snapshot-modal-header-main">
            <h2 className="snapshot-modal-title">{user.name}</h2>
            <span className={`role-chip role-${(user.role || 'default').toLowerCase()}`}>
              {user.role || 'Unknown'}
            </span>
          </div>
          <button type="button" className="snapshot-modal-close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        <div className="snapshot-modal-body">
          {loading ? (
            <div className="snapshot-modal-loading">
              <Spinner className="h-10 w-10" />
            </div>
          ) : error ? (
            <Banner severity="error">{error}</Banner>
          ) : (
            <div className="snapshot-grid">
              <div className="snapshot-card snapshot-card-profile">
                <div className="snapshot-card-header">
                  <User className="snapshot-card-icon" aria-hidden />
                  <h3>Profile Details</h3>
                </div>
                <div className="snapshot-card-content snapshot-profile-list">
                  {profileFields.map(({ label, value }) => (
                    <div key={label} className="snapshot-profile-row">
                      <span className="snapshot-profile-label">{label}</span>
                      <span className="snapshot-profile-value">{value || 'N/A'}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="snapshot-card snapshot-card-stats">
                <div className="snapshot-card-header">
                  <Ticket className="snapshot-card-icon" aria-hidden />
                  <h3>Ticket Summary</h3>
                </div>
                <div className="snapshot-card-content snapshot-stats-grid">
                  <div className="stat-box">
                    <span className="stat-value">{details.ticketStats?.total ?? 0}</span>
                    <span className="stat-label">Total Tickets</span>
                  </div>
                  <div className="stat-box open">
                    <span className="stat-value">{details.ticketStats?.open ?? 0}</span>
                    <span className="stat-label">Open</span>
                  </div>
                  <div className="stat-box closed">
                    <span className="stat-value">{details.ticketStats?.closed ?? 0}</span>
                    <span className="stat-label">Closed</span>
                  </div>
                </div>
              </div>

              <div className="snapshot-card snapshot-card-assets full-width">
                <div className="snapshot-card-header">
                  <ClipboardList className="snapshot-card-icon" aria-hidden />
                  <h3>Allocated Assets</h3>
                  {details.allocations.length > 0 && (
                    <span className="snapshot-asset-count">{details.allocations.length}</span>
                  )}
                </div>
                <div className="snapshot-card-content">
                  {details.allocations.length > 0 ? (
                    <ul className="snapshot-asset-list">
                      {details.allocations.map(alloc => (
                        <li key={alloc._id} className="snapshot-asset-item">
                          <span className="snapshot-asset-name">
                            {alloc.componentId?.name || 'Unknown asset'}
                          </span>
                          <span className="snapshot-asset-serial">
                            {alloc.componentId?.serialNumber || 'No S/N'}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="snapshot-no-assets">No assets are currently allocated to this user.</p>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};


const initialFormState = {
  name: '', email: '', password: '', employeeId: '', seatNumber: '', role: 'employee', domain: '',
};

function UserListPage() {
  // Core component state
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Dialog and form state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [currentUser, setCurrentUser] = useState(initialFormState);

  // Snapshot modal state
  const [snapshotModalOpen, setSnapshotModalOpen] = useState(false);
  const [selectedUserForSnapshot, setSelectedUserForSnapshot] = useState(null);

  // Deletion confirmation state
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [userToDelete, setUserToDelete] = useState(null);
  const [bulkDeleteConfirmOpen, setBulkDeleteConfirmOpen] = useState(false);
  const [bulkUpdateDialogOpen, setBulkUpdateDialogOpen] = useState(false);
  const [bulkUploadDialogOpen, setBulkUploadDialogOpen] = useState(false);
  const [dedupeConfirmOpen, setDedupeConfirmOpen] = useState(false);
  const [bulkUpdateData, setBulkUpdateData] = useState({ field: '', value: '' });
  const [uploadFile, setUploadFile] = useState(null);

  // UI state
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' });
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = useViewportTableRows({ min: 8, max: 14, fallback: 10 });
  
  // State for selection functionality
  const [selectedUsers, setSelectedUsers] = useState(new Set());
  const [isBulkModeVisible, setIsBulkModeVisible] = useState(false);

  // Hotkey effect to toggle bulk selection mode
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.ctrlKey && event.key === 'b') {
        event.preventDefault();
        setIsBulkModeVisible(prev => {
          if (prev) setSelectedUsers(new Set());
          setSnackbar({ open: true, message: `Bulk selection mode ${!prev ? 'enabled' : 'disabled'}.`, severity: 'info' });
          return !prev;
        });
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Socket and Data Fetching Effects
  useEffect(() => {
    socket.connect();
    const onUserAdded = (newUser) => {
      setUsers(prev => [...prev, newUser]);
      setSnackbar({ open: true, message: `User ${newUser.name} added!`, severity: 'success' });
    };
    const onUserDeleted = (deletedUserId) => {
      const ids = Array.isArray(deletedUserId) ? deletedUserId : [deletedUserId];
      setUsers(prev => prev.filter(user => !ids.includes(user._id)));
      setSnackbar({ open: true, message: `${ids.length} user${ids.length > 1 ? 's' : ''} deleted successfully!`, severity: 'warning' });
    };
    const onUserUpdated = (updatedUser) => {
      setUsers(prev => prev.map(user => (user._id === updatedUser._id ? updatedUser : user)));
      setSnackbar({ open: true, message: `User ${updatedUser.name}'s details updated!`, severity: 'info' });
    };
    socket.on('userAdded', onUserAdded);
    socket.on('userDeleted', onUserDeleted);
    socket.on('userUpdated', onUserUpdated);
    return () => {
      socket.off('userAdded'); socket.off('userDeleted'); socket.off('userUpdated');
      socket.disconnect();
    };
  }, []);

  useEffect(() => {
    const fetchUsers = async () => {
      setLoading(true);
      try {
        const response = await api.get('/users');
        setUsers(response.data);
      } catch (err) {
        setError(err.response?.data?.msg || 'You do not have permission to view this page.');
      } finally {
        setLoading(false);
      }
    };
    fetchUsers();
  }, []);
  
  const sortedAndFilteredUsers = useMemo(() => {
    const filtered = users.filter(user =>
      (user.name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (user.email || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (user.employeeId || '').toLowerCase().includes(searchTerm.toLowerCase())
    );
    filtered.sort((a, b) => a.name.localeCompare(b.name));
    return filtered;
  }, [users, searchTerm]);

  const pageCount = Math.max(1, Math.ceil(sortedAndFilteredUsers.length / itemsPerPage));
  const safePage = Math.min(currentPage, pageCount);
  const currentUsers = sortedAndFilteredUsers.slice(
    (safePage - 1) * itemsPerPage,
    safePage * itemsPerPage
  );

  const handlePageChange = (_event, value) => {
    setCurrentPage(value);
  };

  const handleSearchChange = (e) => {
    setSearchTerm(e.target.value);
    setCurrentPage(1);
  };

  // Handlers
  const handleFormChange = (e) => setCurrentUser({...currentUser, [e.target.name]: e.target.value});
  
  const handleSelectAll = (event) => {
    if (event.target.checked) setSelectedUsers(new Set(sortedAndFilteredUsers.map(u => u._id)));
    else setSelectedUsers(new Set());
  };

  const handleSelectUser = (userId) => {
    setSelectedUsers(prev => {
      const newSelected = new Set(prev);
      if (newSelected.has(userId)) newSelected.delete(userId);
      else newSelected.add(userId);
      return newSelected;
    });
  };

  const handleRowClick = (user) => {
    if (isBulkModeVisible) {
      handleSelectUser(user._id);
      return;
    }
    // Open snapshot modal if not in bulk mode
    setSelectedUserForSnapshot(user);
    setSnapshotModalOpen(true);
  };
  
  const handleSaveUser = async () => {
    try {
      if (isEditMode) {
        const { name, email, employeeId, seatNumber, role, password, domain } = currentUser;
        const dataToUpdate = { name, email, employeeId, seatNumber, role, domain };
        if (password && password.trim() !== '') dataToUpdate.password = password;
        await updateUser(currentUser._id, dataToUpdate);
      } else {
        await addUser(currentUser);
      }
      setDialogOpen(false);
    } catch (err) {
      setSnackbar({ open: true, message: err.response?.data?.msg || 'An error occurred.', severity: 'error' });
    }
  };
  
  const handleDeleteUser = async () => {
    if (!userToDelete) return;
    try {
      await deleteUser(userToDelete._id);
      setDeleteConfirmOpen(false);
      setUserToDelete(null);
    } catch (err) {
      setSnackbar({ open: true, message: err.response?.data?.msg || 'Failed to delete user.', severity: 'error' });
    }
  };
  
  const toggleBulkMode = () => {
    setIsBulkModeVisible((prev) => {
      if (prev) setSelectedUsers(new Set());
      return !prev;
    });
  };

  const handleSelectAllFiltered = () => {
    setSelectedUsers(new Set(sortedAndFilteredUsers.map((u) => u._id)));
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
      const res = await api.put('/users/bulk-update', {
        ids: Array.from(selectedUsers),
        field: bulkUpdateData.field,
        value: bulkUpdateData.value,
      });
      const usersRes = await api.get('/users');
      setUsers(usersRes.data);
      setSnackbar({ open: true, message: res.data.msg || 'Users updated.', severity: 'success' });
      setBulkUpdateDialogOpen(false);
      setSelectedUsers(new Set());
      setBulkUpdateData({ field: '', value: '' });
      setIsBulkModeVisible(false);
    } catch (err) {
      setSnackbar({ open: true, message: err.response?.data?.msg || 'Bulk update failed.', severity: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const handleBulkDelete = async () => {
    setLoading(true);
    try {
      const res = await api.post('/users/bulk-delete', { ids: Array.from(selectedUsers) });
      const usersRes = await api.get('/users');
      setUsers(usersRes.data);
      setSnackbar({ open: true, message: res.data.msg || 'Users deleted.', severity: 'warning' });
      setSelectedUsers(new Set());
      setIsBulkModeVisible(false);
    } catch (err) {
      setSnackbar({ open: true, message: err.response?.data?.msg || 'Failed to delete some users.', severity: 'error' });
    } finally {
      setBulkDeleteConfirmOpen(false);
      setLoading(false);
    }
  };

  const handleBulkUpload = async () => {
    if (!uploadFile) {
      setSnackbar({ open: true, message: 'Please choose a file to upload.', severity: 'error' });
      return;
    }

    setLoading(true);
    try {
      const formData = new FormData();
      formData.append('file', uploadFile);
      const res = await api.post('/users/bulk-upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const usersRes = await api.get('/users');
      setUsers(usersRes.data);
      setSnackbar({ open: true, message: res.data.msg || 'Bulk upload completed.', severity: 'success' });
      setBulkUploadDialogOpen(false);
      setUploadFile(null);
    } catch (err) {
      setSnackbar({ open: true, message: err.response?.data?.msg || 'Bulk upload failed.', severity: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const handleDeduplicateNameVariants = async () => {
    setLoading(true);
    try {
      const res = await api.post('/users/deduplicate-name-variants');
      const usersRes = await api.get('/users');
      setUsers(usersRes.data);
      setSnackbar({ open: true, message: res.data.msg || 'Duplicate entries cleaned.', severity: 'success' });
    } catch (err) {
      setSnackbar({ open: true, message: err.response?.data?.msg || 'Could not clean duplicate users.', severity: 'error' });
    } finally {
      setLoading(false);
      setDedupeConfirmOpen(false);
    }
  };

  const allCurrentPageSelected = currentUsers.length > 0
    && currentUsers.every((u) => selectedUsers.has(u._id));
  const showSelectAllFilteredBanner = isBulkModeVisible
    && allCurrentPageSelected
    && sortedAndFilteredUsers.length > currentUsers.length;

  if (error) {
    return (
      <div className="user-page-container p-4">
        <Banner severity="error">{error}</Banner>
      </div>
    );
  }

  return (
    <div className="user-page-container">
      <div className="list-page">
        <ListPageHero
          overline="Access Control"
          titleAccent="User"
          titleRest="Management"
          stats={[
            { label: `${sortedAndFilteredUsers.length} user${sortedAndFilteredUsers.length !== 1 ? 's' : ''}`, accent: true },
          ]}
          actions={(
            <>
              <button
                type="button"
                className="list-page-btn"
                onClick={() => {
                  setBulkUploadDialogOpen(true);
                  setUploadFile(null);
                }}
              >
                Bulk Upload
              </button>
              <button
                type="button"
                className="list-page-btn"
                onClick={() => setDedupeConfirmOpen(true)}
                disabled={loading}
                title="Remove single-name duplicate users when full name exists"
              >
                Clean Duplicates
              </button>
              <button
                type="button"
                className="list-page-btn list-page-btn--primary"
                onClick={() => {
                  setIsEditMode(false);
                  setCurrentUser(initialFormState);
                  setDialogOpen(true);
                  setSearchTerm('');
                }}
              >
                <Plus className="h-4 w-4" aria-hidden /> Add New User
              </button>
            </>
          )}
        />

        <div className="list-page-filters user-filters-container">
          <div className="filter-input-group">
            <Search className="filter-icon h-4 w-4" aria-hidden />
            <input
              type="text"
              className="filter-input has-icon"
              placeholder="Search by name, email, or employee ID..."
              value={searchTerm}
              onChange={handleSearchChange}
            />
          </div>
          <button
            type="button"
            className={`list-page-btn ${isBulkModeVisible ? 'list-page-btn--primary' : ''}`}
            onClick={toggleBulkMode}
            title="Toggle bulk selection (Ctrl+B)"
          >
            <CheckSquare className="h-4 w-4" aria-hidden />
            {isBulkModeVisible ? 'Exit bulk mode' : 'Bulk select'}
          </button>
        </div>

        {selectedUsers.size > 0 ? (
          <div className="bulk-actions-toolbar mx-4 mb-2 flex flex-col rounded-lg border border-red-200 bg-red-50">
            <div className="bulk-actions-toolbar-content flex flex-wrap items-center gap-2 py-2">
              <span className="bulk-actions-selected-count text-sm font-medium text-gray-800">
                {selectedUsers.size} selected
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
                onClick={() => { setSelectedUsers(new Set()); setIsBulkModeVisible(false); }}
              >
                Clear
              </button>
            </div>
            {showSelectAllFilteredBanner ? (
              <div className="bulk-actions-select-all-banner text-sm text-gray-700">
                All {currentUsers.length} on this page are selected.{' '}
                <button
                  type="button"
                  className="bulk-actions-select-all-link underline"
                  onClick={handleSelectAllFiltered}
                >
                  Select all {sortedAndFilteredUsers.length} matching users
                </button>
              </div>
            ) : null}
          </div>
        ) : null}

        {loading ? (
          <div className="user-page-feedback-wrapper">
            <Spinner className="h-12 w-12" />
            <p className="user-page-loading-text">Loading Users...</p>
          </div>
        ) : (
          <div className="list-page-scroll-area scrollable-area">
          <div className="user-table-container">
            <table className="user-list-table">
              <thead>
                <tr>
                  {isBulkModeVisible && (
                    <th style={{ width: '50px' }}>
                      <input
                        type="checkbox"
                        ref={(el) => {
                          if (el) {
                            el.indeterminate =
                              selectedUsers.size > 0 &&
                              selectedUsers.size < sortedAndFilteredUsers.length;
                          }
                        }}
                        checked={
                          sortedAndFilteredUsers.length > 0 &&
                          selectedUsers.size === sortedAndFilteredUsers.length
                        }
                        onChange={handleSelectAll}
                      />
                    </th>
                  )}
                  <th>SR. NO.</th> 
                  <th>Name</th>
                  <th>Email</th>
                  <th>Employee ID</th>
                  <th>Role</th>
                  <th>Domain</th>
                  <th>Register</th>
                  <th style={{textAlign: 'right'}}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {currentUsers.map((user, index) => (
                  <tr 
                    key={user._id} 
                    className={`${selectedUsers.has(user._id) ? 'selected-row' : ''} ${!isBulkModeVisible ? 'is-clickable' : ''}`}
                    onClick={() => handleRowClick(user)}
                  >
                    {isBulkModeVisible && (
                      <td>
                        <input
                          type="checkbox"
                          checked={selectedUsers.has(user._id)}
                          onChange={(e) => {
                            e.stopPropagation();
                            handleSelectUser(user._id);
                          }}
                        />
                      </td>
                    )}
                    <td data-label="SR. NO.">{(safePage - 1) * itemsPerPage + index + 1}</td>
                    <td data-label="Name">{user.name}</td>
                    <td data-label="Email">{user.email}</td>
                    <td data-label="Employee ID">{user.employeeId || 'N/A'}</td>
                    <td data-label="Role">
                      <span className={`role-chip role-${user.role || 'default'}`}>{user.role}</span>
                    </td>
                    <td data-label="Domain">{user.domain || 'N/A'}</td>
                    <td data-label="Register">{new Date(user.createdAt).toLocaleDateString()}</td>
                    <td data-label="Actions" className="actions-cell" onClick={e => e.stopPropagation()}>
          {/* The extra <div className="actions-group"> has been REMOVED */}
          <button className="action-btn" onClick={() => { setIsEditMode(true); setCurrentUser({ ...user, password: '' }); setDialogOpen(true); }} title="Edit User">
            <Pencil className="h-4 w-4" aria-hidden />
          </button>
          <button className="action-btn delete" onClick={() => { setUserToDelete(user); setDeleteConfirmOpen(true); }} title="Delete User">
            <Trash2 className="h-4 w-4" aria-hidden />
          </button>
        </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
            <div className="list-page-pagination">
              <Pagination count={pageCount} page={safePage} onChange={handlePageChange} />
            </div>
          </div>
        )}
      </div>

      <Modal
        open={bulkUploadDialogOpen}
        onClose={() => setBulkUploadDialogOpen(false)}
        title="Bulk Upload Users"
        footer={
          <>
            <button type="button" onClick={() => setBulkUploadDialogOpen(false)} className="rounded border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">
              Cancel
            </button>
            <button type="button" onClick={handleBulkUpload} disabled={loading || !uploadFile} className="rounded bg-[#D32F2F] px-4 py-2 text-sm font-medium text-white hover:bg-[#B71C1C] disabled:opacity-50">
              Upload
            </button>
          </>
        }
      >
        <div className="space-y-3 text-sm text-gray-700">
          <p>
            Upload Excel/CSV with user names. Employee ID is optional. Email will be kept empty for uploaded users.
          </p>
          <input
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
            className={fieldClass}
          />
          <ul className="list-disc pl-5 space-y-1">
            <li>Supported columns: <strong>Name</strong>, optional <strong>Employee ID</strong>, optional Role/Domain/Seat Number.</li>
            <li>If employee ID is missing or duplicate, system generates one automatically.</li>
          </ul>
        </div>
      </Modal>

      <Modal
        open={dedupeConfirmOpen}
        onClose={() => setDedupeConfirmOpen(false)}
        title="Clean duplicate users"
        footer={
          <>
            <button type="button" onClick={() => setDedupeConfirmOpen(false)} className="rounded border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">
              Cancel
            </button>
            <button type="button" onClick={handleDeduplicateNameVariants} disabled={loading} className="rounded bg-[#D32F2F] px-4 py-2 text-sm font-medium text-white hover:bg-[#B71C1C] disabled:opacity-50">
              Clean Now
            </button>
          </>
        }
      >
        <div className="space-y-3 text-sm text-gray-700">
          <p>
            This removes entries with only first name when a full-name variant exists (e.g. &quot;Rahul&quot; + &quot;Rahul Sharma&quot; keeps full name).
          </p>
          <p>
            Linked allocations/inventory mappings are cleaned using existing delete flow.
          </p>
        </div>
      </Modal>

      <Modal
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={isEditMode ? 'Edit User' : 'Add New User'}
        footer={
          <>
            <button type="button" onClick={() => setDialogOpen(false)} className="rounded border border-gray-300 px-4 py-2 text-sm text-black hover:bg-gray-50">
              Cancel
            </button>
            <button type="button" onClick={handleSaveUser} className="rounded bg-[#D32F2F] px-4 py-2 text-sm font-medium text-white hover:bg-[#B71C1C]">
              {isEditMode ? 'Save Changes' : 'Add User'}
            </button>
          </>
        }
      >
        <label className="block text-sm font-medium text-black" htmlFor="user-name">Full Name</label>
        <input id="user-name" autoFocus name="name" type="text" className={fieldClass} value={currentUser.name} onChange={handleFormChange} placeholder="e.g. Jane Smith" />
        <label className="mt-3 block text-sm font-medium text-black" htmlFor="user-email">Email Address</label>
        <input id="user-email" name="email" type="email" className={fieldClass} value={currentUser.email} onChange={handleFormChange} placeholder="e.g. jane.smith@company.com" />
        <label className="mt-3 block text-sm font-medium text-black" htmlFor="user-employeeId">Employee ID</label>
        <input id="user-employeeId" name="employeeId" type="text" className={fieldClass} value={currentUser.employeeId} onChange={handleFormChange} placeholder="e.g. EMP-1024" />
        <label className="mt-3 block text-sm font-medium text-black" htmlFor="user-seatNumber">Seat Number</label>
        <input id="user-seatNumber" name="seatNumber" type="text" className={fieldClass} value={currentUser.seatNumber} onChange={handleFormChange} placeholder="e.g. B2-042" />
        <label className="mt-3 block text-sm font-medium text-black" htmlFor="user-domain">Domain / Department</label>
        <input id="user-domain" name="domain" type="text" className={fieldClass} value={currentUser.domain} onChange={handleFormChange} placeholder="e.g. Engineering" />
        <label className="mt-3 block text-sm font-medium text-black" htmlFor="user-password">
          {isEditMode ? 'New Password (leave blank to keep)' : 'Password'}
        </label>
        <input id="user-password" name="password" type="password" className={fieldClass} value={currentUser.password} onChange={handleFormChange} placeholder={isEditMode ? 'Leave blank to keep current' : 'Min. 8 characters'} />
        <label className="mt-3 block text-sm font-medium text-black" htmlFor="user-role">Role</label>
        <select id="user-role" name="role" className={fieldClass} value={currentUser.role} onChange={handleFormChange}>
          <option value="intern">Intern</option>
          <option value="employee">Employee</option>
          <option value="technician">Technician</option>
          <option value="admin">Admin</option>
        </select>
      </Modal>

      <Modal
        open={deleteConfirmOpen}
        onClose={() => setDeleteConfirmOpen(false)}
        title="Confirm Deletion"
        footer={
          <>
            <button type="button" onClick={() => setDeleteConfirmOpen(false)} className="rounded border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">
              Cancel
            </button>
            <button type="button" onClick={handleDeleteUser} className="rounded bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700">
              Delete
            </button>
          </>
        }
      >
        <p className="text-sm text-gray-700">
          Are you sure you want to delete &quot;{userToDelete?.name}&quot;? This is irreversible.
        </p>
      </Modal>

      <Modal
        open={bulkUpdateDialogOpen}
        onClose={() => setBulkUpdateDialogOpen(false)}
        title="Bulk update users"
        footer={(
          <>
            <button type="button" onClick={() => setBulkUpdateDialogOpen(false)} className="rounded border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">Cancel</button>
            <button type="button" onClick={handleExecuteBulkUpdate} disabled={!bulkUpdateData.field || loading} className="rounded bg-[#D32F2F] px-4 py-2 text-sm font-medium text-white hover:bg-[#B71C1C] disabled:opacity-50">
              Apply to {selectedUsers.size} user(s)
            </button>
          </>
        )}
      >
        <p className="mb-4 text-sm text-gray-700">
          Update a field for all <strong>{selectedUsers.size}</strong> selected users.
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
          {bulkUpdateData.field === 'role' ? (
            <label className="block text-sm font-medium text-gray-700">
              New value
              <select className={`${fieldClass} mt-1`} value={bulkUpdateData.value} onChange={handleBulkUpdateValueChange}>
                <option value="">Select role</option>
                <option value="intern">Intern</option>
                <option value="employee">Employee</option>
                <option value="technician">Technician</option>
                <option value="admin">Admin</option>
              </select>
            </label>
          ) : bulkUpdateData.field ? (
            <label className="block text-sm font-medium text-gray-700">
              New value
              <input className={`${fieldClass} mt-1`} value={bulkUpdateData.value} onChange={handleBulkUpdateValueChange} />
            </label>
          ) : null}
        </div>
      </Modal>

      <Modal
        open={bulkDeleteConfirmOpen}
        onClose={() => setBulkDeleteConfirmOpen(false)}
        title="Delete selected users"
        footer={
          <>
            <button type="button" onClick={() => setBulkDeleteConfirmOpen(false)} className="rounded border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">
              Cancel
            </button>
            <button type="button" onClick={handleBulkDelete} disabled={loading} className="rounded bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50">
              Delete {selectedUsers.size} user(s)
            </button>
          </>
        }
      >
        <div className="space-y-3 text-sm text-gray-700">
          <p>
            Delete <strong>{selectedUsers.size}</strong> selected user(s)? This cannot be undone.
          </p>
          <ul className="list-disc space-y-1 pl-5">
            <li>Each user&apos;s allocation (if any) will also be removed.</li>
            <li>Assigned equipment will return to inventory.</li>
            <li>Your own account cannot be deleted in bulk.</li>
          </ul>
        </div>
      </Modal>

      <Toast
        open={snackbar.open}
        message={snackbar.message}
        severity={snackbar.severity}
        onClose={() => setSnackbar({ ...snackbar, open: false })}
      />

      {/* Render the Snapshot Modal */}
      <UserSnapshotModal
        isOpen={snapshotModalOpen}
        onClose={() => setSnapshotModalOpen(false)}
        user={selectedUserForSnapshot}
      />
    </div>
  );
}

export default UserListPage;