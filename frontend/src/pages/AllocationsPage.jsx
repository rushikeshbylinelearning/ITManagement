import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  PageLayout,
  Button,
  Card,
  CardContent,
  Badge,
  Input,
  Select,
  SortControls,
  Spinner,
  EmptyState,
  Modal,
  Textarea,
  IntelligentBulkPanel,
  SelectableCheckbox,
} from '@/components/ui';
import {
  GitBranch,
  Search,
  User,
  Calendar,
  Plus,
  Edit,
  Trash2,
  FileSpreadsheet,
  Upload,
  AlertTriangle,
  MoreVertical,
  Eye,
} from 'lucide-react';
import { allocationsAPI, usersAPI, workstationsAPI, inventoryAPI } from '@/services/api';
import { useAuth } from '@/contexts/AuthContext';
import { useBulkSelection } from '@/hooks/useBulkSelection';
import { createAllocationsBulkConfig } from '@/bulk/pageBulkConfigs';

export function AllocationsPage() {
  const { isAdmin, isManager, isStaff } = useAuth();
  const canManage = isAdmin || isManager;
  const [allocations, setAllocations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState('desc');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showViewModal, setShowViewModal] = useState(false);
  const [selectedAllocation, setSelectedAllocation] = useState(null);
  const [openMenuId, setOpenMenuId] = useState(null);
  const bulkResetKey = `${searchTerm}-${statusFilter}`;

  // Keyboard navigation for action menu
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (openMenuId && e.key === 'Escape') {
        setOpenMenuId(null);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [openMenuId]);

  const filteredAllocations = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return allocations.filter((allocation) => {
      if (statusFilter !== 'all' && allocation.status !== statusFilter) return false;
      if (!q) return true;
      const assignee =
        allocation.allocatedTo?.fullName ||
        allocation.allocatedTo?.name ||
        allocation.allocatedToName ||
        '';
      return (
        allocation.allocationId?.toLowerCase().includes(q) ||
        allocation.itemCode?.toLowerCase().includes(q) ||
        allocation.itemName?.toLowerCase().includes(q) ||
        assignee.toLowerCase().includes(q)
      );
    });
  }, [allocations, searchTerm, statusFilter]);

  const selection = useBulkSelection(
    filteredAllocations,
    (allocation) => allocation._id,
    bulkResetKey
  );
  const { toggle, isSelected } = selection;

  const loadAllocations = useCallback(async () => {
    try {
      setLoading(true);
      const response = await allocationsAPI.getAll({ sortBy, sortOrder });
      setAllocations(response.data.allocations || []);
    } catch (error) {
      console.error('Failed to load allocations:', error);
    } finally {
      setLoading(false);
    }
  }, [sortBy, sortOrder]);

  const bulkConfig = useMemo(
    () => createAllocationsBulkConfig({ allocationsAPI, onComplete: loadAllocations }),
    [loadAllocations]
  );

  const fetchAllMatchingAllocations = useCallback(async () => {
    const response = await allocationsAPI.getAll({
      status: statusFilter !== 'all' ? statusFilter : undefined,
      sortBy,
      sortOrder,
    });
    const list = response.data.allocations || [];
    const q = searchTerm.trim().toLowerCase();
    if (!q) return list;
    return list.filter((allocation) => {
      const assignee =
        allocation.allocatedTo?.fullName ||
        allocation.allocatedTo?.name ||
        allocation.allocatedToName ||
        '';
      return (
        allocation.allocationId?.toLowerCase().includes(q) ||
        allocation.itemCode?.toLowerCase().includes(q) ||
        allocation.itemName?.toLowerCase().includes(q) ||
        assignee.toLowerCase().includes(q)
      );
    });
  }, [searchTerm, statusFilter, sortBy, sortOrder]);

  useEffect(() => {
    loadAllocations();
  }, [loadAllocations]);

  const getStatusColor = (status) => {
    switch (status) {
      case 'active':
        return 'success';
      case 'pending':
        return 'warning';
      case 'returned':
        return 'info';
      case 'overdue':
        return 'danger';
      case 'cancelled':
        return 'default';
      default:
        return 'default';
    }
  };

  const getAssigneeName = (allocation) => {
    const name =
      allocation.allocatedTo?.fullName ||
      allocation.allocatedTo?.name ||
      allocation.allocatedToName ||
      'Unknown';
    const referenceCode = allocation.allocatedTo?.referenceCode;
    return referenceCode ? `${name} (${referenceCode})` : name;
  };

  const getItemLabel = (allocation) =>
    allocation.itemCode ||
    allocation.itemName ||
    allocation.system?.systemId ||
    allocation.asset?.assetTag ||
    allocation.allocationId ||
    'N/A';

  const handleDeleteAllocation = async (allocation) => {
    if (!confirm(`Delete allocation ${allocation.allocationId || allocation._id}?`)) return;
    try {
      await allocationsAPI.delete(allocation._id);
      loadAllocations();
    } catch (error) {
      alert(error.response?.data?.message || 'Failed to delete allocation');
    }
  };

  const handleReturnAllocation = async (allocation) => {
    if (!confirm(`Mark allocation ${allocation.allocationId} as returned?`)) return;
    try {
      await allocationsAPI.returnItem(allocation._id, {
        returnNotes: 'Returned from allocations page',
        condition: 'good',
      });
      loadAllocations();
    } catch (error) {
      alert(error.response?.data?.message || 'Failed to return allocation');
    }
  };

  return (
    <PageLayout
      title={isStaff ? 'Allocations' : 'My Allocations'}
      subtitle={
        isStaff
          ? 'Track asset and system allocations'
          : 'View systems and items allocated to you'
      }
      action={
        canManage && (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              leftIcon={<FileSpreadsheet className="h-4 w-4" />}
              onClick={() => setShowImportModal(true)}
            >
              Import Excel
            </Button>
            <Button
              variant="outline"
              leftIcon={<FileSpreadsheet className="h-4 w-4" />}
              onClick={async () => {
                try {
                  const response = await allocationsAPI.exportReport();
                  const url = URL.createObjectURL(response.data);
                  const link = document.createElement('a');
                  link.href = url;
                  link.download = 'allocation-report.csv';
                  link.click();
                  URL.revokeObjectURL(url);
                } catch (error) {
                  alert(
                    error.response?.data?.msg ||
                      error.response?.data?.message ||
                      'Failed to export report'
                  );
                }
              }}
            >
              Export report
            </Button>
            <Button
              variant="primary"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={() => setShowCreateModal(true)}
            >
              Add Allocation
            </Button>
          </div>
        )
      }
    >
      <div className="space-y-3">
        <Card padding={false}>
          <CardContent className="p-3">
            <div className="filter-bar">
              <div className="filter-grow">
                <Input
                  placeholder="Search allocations..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  icon={<Search className="w-4 h-4" />}
                />
              </div>
              <div className="filter-select">
                <Select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  options={[
                    { value: 'all', label: 'All Status' },
                    { value: 'active', label: 'Active' },
                    { value: 'returned', label: 'Returned' },
                    { value: 'overdue', label: 'Overdue' },
                    { value: 'cancelled', label: 'Cancelled' },
                  ]}
                />
              </div>
              <SortControls
                sortBy={sortBy}
                sortOrder={sortOrder}
                onSortByChange={setSortBy}
                onSortOrderChange={setSortOrder}
                options={[
                  { value: 'createdAt', label: 'Date Created' },
                  { value: 'allocationDate', label: 'Allocation Date' },
                  { value: 'expectedReturnDate', label: 'Return Date' },
                  { value: 'itemName', label: 'Item Name' },
                  { value: 'allocatedToName', label: 'User Name' },
                  { value: 'status', label: 'Status' },
                ]}
              />
            </div>
          </CardContent>
        </Card>

        {canManage && (
          <IntelligentBulkPanel
            canManage={canManage}
            visibleItems={filteredAllocations}
            getItemId={(allocation) => allocation._id}
            getItemLabel={(allocation) =>
              allocation.itemCode || allocation.itemName || allocation.allocationId
            }
            selection={selection}
            presets={bulkConfig.presets}
            actions={bulkConfig.actions}
            summarizeSelection={bulkConfig.summarizeSelection}
            fetchAllMatching={fetchAllMatchingAllocations}
          />
        )}

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Spinner size="lg" />
          </div>
        ) : filteredAllocations.length === 0 ? (
          <EmptyState
            icon={GitBranch}
            title="No Allocations Found"
            description={
              searchTerm || statusFilter !== 'all'
                ? 'Try adjusting your filters'
                : isStaff
                  ? 'No allocations have been made yet'
                  : 'No items are currently allocated to you'
            }
            action={
              canManage && {
                label: 'Add Allocation',
                onClick: () => setShowCreateModal(true),
              }
            }
          />
        ) : (
          <div className="content-grid">
            {filteredAllocations.map((allocation) => (
              <Card key={allocation._id} padding={false} className="hover:shadow-card-hover transition-shadow">
                <CardContent className="p-4">
                  {canManage && (
                    <div className="mb-3 flex items-center justify-between">
                      <SelectableCheckbox
                        checked={isSelected(allocation._id)}
                        onChange={() => toggle(allocation._id)}
                        label={`Select ${getItemLabel(allocation)}`}
                      />
                      <Badge variant={getStatusColor(allocation.status)} size="sm">
                        {allocation.status}
                      </Badge>
                    </div>
                  )}

                  <div className="mb-4 flex items-start gap-3">
                    <div className="rounded-lg bg-info-100 p-2">
                      <GitBranch className="h-5 w-5 text-info-600" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="truncate font-semibold text-charcoal-800">
                        {getItemLabel(allocation)}
                      </h3>
                      <p className="truncate text-sm text-charcoal-500">
                        {allocation.itemName || allocation.itemType}
                      </p>
                    </div>
                  </div>

                  <div className="mb-4 space-y-2">
                    <div className="flex items-center gap-2 text-sm text-charcoal-500">
                      <User className="h-4 w-4" />
                      <span className="truncate">{getAssigneeName(allocation)}</span>
                    </div>
                    <div className="flex items-center gap-2 text-sm text-charcoal-500">
                      <Calendar className="h-4 w-4" />
                      <span>
                        {allocation.allocationDate
                          ? new Date(allocation.allocationDate).toLocaleDateString()
                          : '—'}
                      </span>
                    </div>
                  </div>

                  {allocation.purpose && (
                    <p className="mb-4 line-clamp-2 text-sm text-charcoal-500">
                      {allocation.purpose}
                    </p>
                  )}

                  {canManage && (
                    <div className="relative">
                      <Button
                        variant="outline"
                        size="sm"
                        leftIcon={<MoreVertical className="h-4 w-4" />}
                        onClick={() => setOpenMenuId(openMenuId === allocation._id ? null : allocation._id)}
                        aria-expanded={openMenuId === allocation._id}
                        aria-haspopup="menu"
                        aria-label={`Actions for allocation ${getItemLabel(allocation)}`}
                      >
                        Actions
                      </Button>
                      
                      {openMenuId === allocation._id && (
                        <>
                          <div 
                            className="fixed inset-0 z-10" 
                            onClick={() => setOpenMenuId(null)}
                            aria-hidden="true"
                          />
                          <div 
                            className="absolute left-0 top-full z-20 mt-1 w-48 rounded-lg border border-surface-border bg-surface-raised shadow-lg"
                            role="menu"
                            aria-label="Allocation actions"
                          >
                            <button
                              role="menuitem"
                              className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm text-charcoal-700 hover:bg-surface-muted transition-colors"
                              onClick={() => {
                                setSelectedAllocation(allocation);
                                setShowViewModal(true);
                                setOpenMenuId(null);
                              }}
                            >
                              <Eye className="h-4 w-4" />
                              View Details
                            </button>
                            <button
                              role="menuitem"
                              className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm text-charcoal-700 hover:bg-surface-muted transition-colors"
                              onClick={() => {
                                setSelectedAllocation(allocation);
                                setShowEditModal(true);
                                setOpenMenuId(null);
                              }}
                            >
                              <Edit className="h-4 w-4" />
                              Edit
                            </button>
                            {(allocation.status === 'active' || allocation.status === 'overdue') && (
                              <button
                                role="menuitem"
                                className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm text-charcoal-700 hover:bg-surface-muted transition-colors"
                                onClick={() => {
                                  handleReturnAllocation(allocation);
                                  setOpenMenuId(null);
                                }}
                              >
                                <GitBranch className="h-4 w-4" />
                                Return
                              </button>
                            )}
                            <button
                              role="menuitem"
                              className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm text-danger-600 hover:bg-danger-50 transition-colors rounded-b-lg"
                              onClick={() => {
                                handleDeleteAllocation(allocation);
                                setOpenMenuId(null);
                              }}
                            >
                              <Trash2 className="h-4 w-4" />
                              Delete
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      {showCreateModal && (
        <CreateAllocationModal
          onClose={() => setShowCreateModal(false)}
          onSuccess={() => {
            setShowCreateModal(false);
            loadAllocations();
          }}
        />
      )}

      {showImportModal && (
        <ImportAllocationsModal
          onClose={() => setShowImportModal(false)}
          onImported={loadAllocations}
        />
      )}

      {showEditModal && selectedAllocation && (
        <EditAllocationModal
          allocation={selectedAllocation}
          onClose={() => {
            setShowEditModal(false);
            setSelectedAllocation(null);
          }}
          onSuccess={() => {
            setShowEditModal(false);
            setSelectedAllocation(null);
            loadAllocations();
          }}
          onDelete={async () => {
            await handleDeleteAllocation(selectedAllocation);
            setShowEditModal(false);
            setSelectedAllocation(null);
          }}
        />
      )}

      {showViewModal && selectedAllocation && (
        <ViewAllocationModal
          allocation={selectedAllocation}
          onClose={() => {
            setShowViewModal(false);
            setSelectedAllocation(null);
          }}
        />
      )}
    </PageLayout>
  );
}

function ImportAllocationsModal({ onClose, onImported }) {
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  const handleImport = async (event) => {
    event.preventDefault();
    if (!file) {
      setError('Select an Excel file');
      return;
    }

    setLoading(true);
    setError('');
    setResult(null);
    try {
      const response = await allocationsAPI.importExcel(file);
      setResult(response.data.result);
      if (response.data.result?.allocationsCreated > 0) onImported();
    } catch (err) {
      setError(
        err.response?.data?.msg ||
          err.response?.data?.message ||
          'Failed to import allocation file'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal isOpen onClose={onClose} title="Import Users and Allocations" size="lg">
      <form onSubmit={handleImport} className="space-y-4">
        <div className="rounded-lg border border-info-200 bg-info-50 p-3 text-sm text-info-800">
          Required columns: Reference Code, User Name, Department, and Item Code or
          Device ID. Email is optional. Device specification columns are imported into
          a QR-enabled IT System. New users receive the initial password{' '}
          <strong>BYL@2026</strong>.
        </div>

        <label className="block">
          <span className="label">Allocation Excel file</span>
          <input
            type="file"
            accept=".xlsx,.xls"
            onChange={(event) => {
              setFile(event.target.files?.[0] || null);
              setError('');
              setResult(null);
            }}
            className="block w-full rounded-lg border border-surface-border bg-surface-raised px-3 py-2 text-sm text-charcoal-700 file:mr-3 file:rounded-md file:border-0 file:bg-charcoal-700 file:px-3 file:py-1.5 file:text-sm file:text-surface-raised"
          />
        </label>

        {error && (
          <div className="rounded-lg border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-700">
            {error}
          </div>
        )}

        {result && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {[
                ['Rows', result.totalRows],
                ['Users created', result.usersCreated],
                ['Systems created', result.systemsCreated],
                ['Allocations', result.allocationsCreated],
                ['Skipped', result.skipped?.length || 0],
              ].map(([label, value]) => (
                <div key={label} className="rounded-lg bg-surface-muted p-3">
                  <p className="text-lg font-semibold text-charcoal-800">{value}</p>
                  <p className="text-xs text-charcoal-500">{label}</p>
                </div>
              ))}
            </div>

            {result.errors?.length > 0 && (
              <div className="max-h-48 overflow-y-auto rounded-lg border border-warning-200">
                <div className="flex items-center gap-2 bg-warning-50 px-3 py-2 text-sm font-medium text-warning-800">
                  <AlertTriangle className="h-4 w-4" />
                  {result.errors.length} rows need attention
                </div>
                <ul className="divide-y divide-warning-100 text-sm">
                  {result.errors.map((rowError, index) => (
                    <li key={`${rowError.row}-${index}`} className="px-3 py-2 text-charcoal-700">
                      Row {rowError.row}: {rowError.message}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        <div className="flex justify-end gap-3 pt-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={loading}>
            Close
          </Button>
          <Button
            type="submit"
            variant="primary"
            leftIcon={<Upload className="h-4 w-4" />}
            loading={loading}
            disabled={!file}
          >
            Import
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function CreateAllocationModal({ onClose, onSuccess }) {
  const [users, setUsers] = useState([]);
  const [systems, setSystems] = useState([]);
  const [inventoryItems, setInventoryItems] = useState([]);
  const [loadingLists, setLoadingLists] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [formData, setFormData] = useState({
    itemType: 'system',
    itemId: '',
    allocatedTo: '',
    quantity: 1,
    purpose: '',
    expectedReturnDate: '',
  });

  useEffect(() => {
    const load = async () => {
      try {
        const [usersRes, workstationsRes, inventoryRes] = await Promise.all([
          usersAPI.getAll({ limit: 200 }),
          workstationsAPI.getAll({ limit: 200 }),
          inventoryAPI.getAll({ limit: 200 }),
        ]);
        setUsers(usersRes.data.users || []);
        setSystems(workstationsRes.data.workstations || []);
        setInventoryItems(inventoryRes.data.items || []);
      } catch (err) {
        console.error(err);
      } finally {
        setLoadingLists(false);
      }
    };
    load();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const itemModel = formData.itemType === 'system' ? 'ITSystem' : 'InventoryItem';
      const selectedItem =
        formData.itemType === 'system'
          ? systems.find((s) => s._id === formData.itemId)
          : inventoryItems.find((i) => i._id === formData.itemId);

      await allocationsAPI.create({
        itemType: formData.itemType,
        item: formData.itemId,
        itemModel,
        itemName: selectedItem?.name,
        itemCode: selectedItem?.systemId || selectedItem?.itemCode,
        allocatedTo: formData.allocatedTo,
        quantity: Number(formData.quantity) || 1,
        purpose: formData.purpose,
        expectedReturnDate: formData.expectedReturnDate || undefined,
        status: 'active',
      });
      onSuccess();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create allocation');
    } finally {
      setLoading(false);
    }
  };

  const itemOptions =
    formData.itemType === 'system'
      ? systems.map((s) => ({ value: s._id, label: `${s.systemId} — ${s.name}` }))
      : inventoryItems.map((i) => ({ value: i._id, label: i.name }));

  return (
    <Modal isOpen onClose={onClose} title="Add Allocation" size="lg">
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-lg border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-700">
            {error}
          </div>
        )}

        {loadingLists ? (
          <div className="flex justify-center py-6">
            <Spinner />
          </div>
        ) : (
          <>
            <Select
              label="Item Type"
              value={formData.itemType}
              onChange={(e) =>
                setFormData({ ...formData, itemType: e.target.value, itemId: '' })
              }
              options={[
                { value: 'system', label: 'IT System' },
                { value: 'inventory', label: 'Inventory Item' },
              ]}
            />

            <Select
              label="Item"
              value={formData.itemId}
              onChange={(e) => setFormData({ ...formData, itemId: e.target.value })}
              required
              options={[{ value: '', label: 'Select item' }, ...itemOptions]}
            />

            <Select
              label="Assign To"
              value={formData.allocatedTo}
              onChange={(e) => setFormData({ ...formData, allocatedTo: e.target.value })}
              required
              options={[
                { value: '', label: 'Select user' },
                ...users.map((u) => ({
                  value: u._id,
                  label: `${u.fullName || u.name} (${u.referenceCode || u.email})`,
                })),
              ]}
            />

            <Input
              label="Quantity"
              type="number"
              min="1"
              value={formData.quantity}
              onChange={(e) => setFormData({ ...formData, quantity: e.target.value })}
              required
            />

            <Input
              label="Expected Return Date"
              type="date"
              value={formData.expectedReturnDate}
              onChange={(e) =>
                setFormData({ ...formData, expectedReturnDate: e.target.value })
              }
            />

            <Textarea
              label="Purpose"
              value={formData.purpose}
              onChange={(e) => setFormData({ ...formData, purpose: e.target.value })}
              rows={3}
            />
          </>
        )}

        <div className="flex justify-end gap-3 pt-2">
          <Button variant="outline" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={loading} disabled={loadingLists}>
            Create Allocation
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function ViewAllocationModal({ allocation, onClose }) {
  const formatDate = (dateString) => {
    if (!dateString) return '—';
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'active':
        return 'success';
      case 'pending':
        return 'warning';
      case 'returned':
        return 'info';
      case 'overdue':
        return 'danger';
      case 'cancelled':
        return 'default';
      default:
        return 'default';
    }
  };

  const getAssigneeName = () => {
    const name =
      allocation.allocatedTo?.fullName ||
      allocation.allocatedTo?.name ||
      allocation.allocatedToName ||
      'Unknown';
    const referenceCode = allocation.allocatedTo?.referenceCode;
    const email = allocation.allocatedTo?.email;
    return { name, referenceCode, email };
  };

  const assignee = getAssigneeName();

  return (
    <Modal isOpen onClose={onClose} title="Allocation Details" size="lg">
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="label">Allocation ID</label>
            <p className="text-charcoal-800 font-medium">
              {allocation.allocationId || allocation._id}
            </p>
          </div>
          
          <div>
            <label className="label">Status</label>
            <div className="pt-1">
              <Badge variant={getStatusColor(allocation.status)}>
                {allocation.status}
              </Badge>
            </div>
          </div>

          <div>
            <label className="label">Item Type</label>
            <p className="text-charcoal-800">
              {allocation.itemType || allocation.itemModel || '—'}
            </p>
          </div>

          <div>
            <label className="label">Item Name</label>
            <p className="text-charcoal-800">{allocation.itemName || '—'}</p>
          </div>

          <div>
            <label className="label">Item Code</label>
            <p className="text-charcoal-800">{allocation.itemCode || '—'}</p>
          </div>

          <div>
            <label className="label">Quantity</label>
            <p className="text-charcoal-800">{allocation.quantity || 1}</p>
          </div>
        </div>

        <div className="border-t border-surface-border pt-4">
          <h4 className="font-semibold text-charcoal-800 mb-3">Allocated To</h4>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Name</label>
              <p className="text-charcoal-800">{assignee.name}</p>
            </div>
            
            {assignee.email && (
              <div>
                <label className="label">Email</label>
                <p className="text-charcoal-800">{assignee.email}</p>
              </div>
            )}

            {assignee.referenceCode && (
              <div>
                <label className="label">Reference Code</label>
                <p className="text-charcoal-800">{assignee.referenceCode}</p>
              </div>
            )}
          </div>
        </div>

        <div className="border-t border-surface-border pt-4">
          <h4 className="font-semibold text-charcoal-800 mb-3">Timeline</h4>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Allocation Date</label>
              <p className="text-charcoal-800">{formatDate(allocation.allocationDate)}</p>
            </div>

            <div>
              <label className="label">Expected Return Date</label>
              <p className="text-charcoal-800">{formatDate(allocation.expectedReturnDate)}</p>
            </div>

            {allocation.actualReturnDate && (
              <div>
                <label className="label">Actual Return Date</label>
                <p className="text-charcoal-800">{formatDate(allocation.actualReturnDate)}</p>
              </div>
            )}

            <div>
              <label className="label">Created At</label>
              <p className="text-charcoal-800">{formatDate(allocation.createdAt)}</p>
            </div>

            {allocation.updatedAt && (
              <div>
                <label className="label">Last Updated</label>
                <p className="text-charcoal-800">{formatDate(allocation.updatedAt)}</p>
              </div>
            )}
          </div>
        </div>

        {(allocation.purpose || allocation.notes || allocation.returnNotes) && (
          <div className="border-t border-surface-border pt-4">
            <h4 className="font-semibold text-charcoal-800 mb-3">Additional Information</h4>
            <div className="space-y-3">
              {allocation.purpose && (
                <div>
                  <label className="label">Purpose</label>
                  <p className="text-charcoal-800">{allocation.purpose}</p>
                </div>
              )}

              {allocation.notes && (
                <div>
                  <label className="label">Notes</label>
                  <p className="text-charcoal-800">{allocation.notes}</p>
                </div>
              )}

              {allocation.returnNotes && (
                <div>
                  <label className="label">Return Notes</label>
                  <p className="text-charcoal-800">{allocation.returnNotes}</p>
                </div>
              )}
            </div>
          </div>
        )}

        {(allocation.condition?.atAllocation || allocation.condition?.atReturn) && (
          <div className="border-t border-surface-border pt-4">
            <h4 className="font-semibold text-charcoal-800 mb-3">Condition</h4>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {allocation.condition?.atAllocation && (
                <div>
                  <label className="label">At Allocation</label>
                  <p className="text-charcoal-800 capitalize">
                    {allocation.condition.atAllocation}
                  </p>
                </div>
              )}

              {allocation.condition?.atReturn && (
                <div>
                  <label className="label">At Return</label>
                  <p className="text-charcoal-800 capitalize">
                    {allocation.condition.atReturn}
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {allocation.approval && (
          <div className="border-t border-surface-border pt-4">
            <h4 className="font-semibold text-charcoal-800 mb-3">Approval</h4>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="label">Status</label>
                <p className="text-charcoal-800 capitalize">
                  {allocation.approval.status || '—'}
                </p>
              </div>

              {allocation.approval.approvedBy && (
                <div>
                  <label className="label">Approved By</label>
                  <p className="text-charcoal-800">
                    {allocation.approval.approvedBy.name || '—'}
                  </p>
                </div>
              )}

              {allocation.approval.approvedAt && (
                <div>
                  <label className="label">Approved At</label>
                  <p className="text-charcoal-800">{formatDate(allocation.approval.approvedAt)}</p>
                </div>
              )}
            </div>
          </div>
        )}

        <div className="flex justify-end pt-2">
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function EditAllocationModal({ allocation, onClose, onSuccess, onDelete }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [formData, setFormData] = useState({
    status: allocation.status,
    purpose: allocation.purpose || '',
    notes: allocation.notes || '',
    expectedReturnDate: allocation.expectedReturnDate
      ? new Date(allocation.expectedReturnDate).toISOString().split('T')[0]
      : '',
    quantity: allocation.quantity || 1,
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await allocationsAPI.update(allocation._id, {
        status: formData.status,
        purpose: formData.purpose,
        notes: formData.notes,
        expectedReturnDate: formData.expectedReturnDate || undefined,
        quantity: Number(formData.quantity) || 1,
      });
      onSuccess();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update allocation');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal isOpen onClose={onClose} title="Edit Allocation" size="lg">
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-lg border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-700">
            {error}
          </div>
        )}

        <Select
          label="Status"
          value={formData.status}
          onChange={(e) => setFormData({ ...formData, status: e.target.value })}
          options={[
            { value: 'active', label: 'Active' },
            { value: 'returned', label: 'Returned' },
            { value: 'overdue', label: 'Overdue' },
            { value: 'cancelled', label: 'Cancelled' },
          ]}
        />

        <Input
          label="Quantity"
          type="number"
          min="1"
          value={formData.quantity}
          onChange={(e) => setFormData({ ...formData, quantity: e.target.value })}
        />

        <Input
          label="Expected Return Date"
          type="date"
          value={formData.expectedReturnDate}
          onChange={(e) =>
            setFormData({ ...formData, expectedReturnDate: e.target.value })
          }
        />

        <Textarea
          label="Purpose"
          value={formData.purpose}
          onChange={(e) => setFormData({ ...formData, purpose: e.target.value })}
          rows={2}
        />

        <Textarea
          label="Notes"
          value={formData.notes}
          onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
          rows={3}
        />

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <Button
            type="button"
            variant="danger"
            leftIcon={<Trash2 className="h-4 w-4" />}
            onClick={onDelete}
            disabled={loading}
          >
            Delete
          </Button>
          <div className="flex gap-3">
            <Button variant="outline" onClick={onClose} disabled={loading}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={loading}>
              Save Changes
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
