import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  PageLayout,
  Button,
  Card,
  CardContent,
  Badge,
  Input,
  Select,
  Spinner,
  EmptyState,
  Modal,
  Textarea,
  IntelligentBulkPanel,
  SelectableCheckbox,
} from '@/components/ui';
import {
  GitBranch,
  Plus,
  Edit,
  Trash2,
  FileSpreadsheet,
  Upload,
  AlertTriangle,
  MoreVertical,
  Eye,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { allocationsAPI, usersAPI, workstationsAPI, inventoryAPI } from '@/services/api';
import { useAuth } from '@/contexts/AuthContext';
import { useBulkSelection } from '@/hooks/useBulkSelection';
import { createAllocationsBulkConfig } from '@/bulk/pageBulkConfigs';

const asDetails = (value) => {
  if (!value) return {};
  if (value instanceof Map) return Object.fromEntries(value.entries());
  if (typeof value === 'object') return value;
  return {};
};

const inferComponentKind = (allocation) => {
  if (allocation.componentKind) return String(allocation.componentKind).toLowerCase();
  const text = `${allocation.item?.deviceType || ''} ${allocation.item?.category || ''} ${allocation.itemName || ''}`.toLowerCase();
  if (text.includes('monitor')) return 'monitor';
  if (text.includes('keyboard')) return 'keyboard';
  if (text.includes('mouse')) return 'mouse';
  if (text.includes('cpu') || text.includes('cabinet') || text.includes('desktop') || text.includes('laptop') || text.includes('all in one')) {
    return 'cpu';
  }
  if (text.includes('ups')) return 'ups';
  return 'other';
};

const buildAllocationRows = (allocations) => {
  const groups = new Map();

  for (const allocation of allocations) {
    const userId = allocation.allocatedTo?._id || allocation.allocatedTo || 'unknown';
    const key =
      allocation.importRowKey ||
      (allocation.importSource && allocation.sourceRow
        ? `ROW:${allocation.importSource}:${userId}:${allocation.sourceRow}`
        : `SINGLE:${allocation._id}`);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(allocation);
  }

  return [...groups.entries()].map(([key, items]) => {
    const sorted = [...items].sort(
      (a, b) => new Date(b.allocationDate || b.createdAt || 0) - new Date(a.allocationDate || a.createdAt || 0)
    );
    const primary = sorted[0];
    const details = asDetails(primary.sourceDetails);
    const byKind = {};
    for (const item of sorted) {
      const kind = inferComponentKind(item);
      if (!byKind[kind]) byKind[kind] = item;
    }

    const statuses = sorted.map((item) => item.status);
    const status = statuses.includes('overdue')
      ? 'overdue'
      : statuses.includes('active')
        ? 'active'
        : statuses.includes('returned')
          ? 'returned'
          : primary.status;

    return {
      id: key,
      allocationIds: sorted.map((item) => item._id),
      allocations: sorted,
      primary,
      status,
      allocationDate: primary.allocationDate || primary.createdAt,
      deviceId:
        details['Device ID'] ||
        byKind.cpu?.item?.bylineDeviceId ||
        byKind.cpu?.itemCode ||
        primary.itemCode ||
        '—',
      employeeCode:
        details['Employee Code'] ||
        primary.allocatedTo?.referenceCode ||
        primary.allocatedTo?.employeeId ||
        '—',
      employeeName:
        details['Employee Name'] ||
        primary.allocatedTo?.name ||
        primary.allocatedToName ||
        'Unknown',
      role: details.Role || primary.allocatedTo?.department || '—',
      device:
        details.Device ||
        byKind.cpu?.item?.deviceType ||
        byKind.cpu?.item?.category ||
        (byKind.cpu ? 'DESKTOP' : '—'),
      monitorMake: details['Monitor make'] || byKind.monitor?.item?.brand || '—',
      monitorSerial:
        details['Monitor Serial No'] || byKind.monitor?.item?.serialNumber || '—',
      keyboardMake: details['Keyboard make'] || byKind.keyboard?.item?.brand || '—',
      keyboardSerial:
        details['KB Serial No'] || byKind.keyboard?.item?.serialNumber || '—',
      mouseMake: details['Mouse make'] || byKind.mouse?.item?.brand || '—',
      mouseSerial: details['Mouse Serial No'] || byKind.mouse?.item?.serialNumber || '—',
      cpuBox: details['CPU Box'] || byKind.cpu?.item?.brand || byKind.cpu?.itemName || '—',
      cpuSerial: details['CPU Serial No'] || byKind.cpu?.item?.serialNumber || '—',
      processor: details.Processor || byKind.cpu?.item?.specifications?.processor || '—',
      gpu:
        details.GPU ||
        byKind.cpu?.item?.specifications?.gpu ||
        byKind.cpu?.item?.specifications?.['Graphic Card'] ||
        '—',
      ram: details.RAM || byKind.cpu?.item?.specifications?.ram || '—',
      hdd:
        details.HDD ||
        byKind.cpu?.item?.specifications?.storage ||
        byKind.cpu?.item?.specifications?.hdd ||
        '—',
      componentCount: sorted.length,
    };
  });
};

const MAKE_CELL = 'bg-surface-muted/60 text-charcoal-800';

const ROW_SEARCH_FIELDS = [
  'deviceId',
  'employeeCode',
  'employeeName',
  'role',
  'device',
  'monitorMake',
  'monitorSerial',
  'keyboardMake',
  'keyboardSerial',
  'mouseMake',
  'mouseSerial',
  'cpuBox',
  'cpuSerial',
  'processor',
  'gpu',
  'ram',
  'hdd',
  'status',
];

const displayValue = (value) => (value && value !== '—' ? String(value) : '');

const distinctRowOptions = (rows, key, allLabel) => [
  { value: 'all', label: allLabel },
  ...[...new Set(rows.map((row) => displayValue(row[key])).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }))
    .map((value) => ({ value, label: value })),
];

const filterAllocationRows = (rows, { searchTerm, statusFilter, roleFilter, deviceFilter, makeFilter }) => {
  const q = searchTerm.trim().toLowerCase();
  return rows.filter((row) => {
    if (statusFilter !== 'all' && row.status !== statusFilter) return false;
    if (roleFilter !== 'all' && row.role !== roleFilter) return false;
    if (deviceFilter !== 'all' && row.device !== deviceFilter) return false;
    if (makeFilter !== 'all' && row.monitorMake !== makeFilter) return false;
    if (!q) return true;
    return ROW_SEARCH_FIELDS.some((field) =>
      String(row[field] || '').toLowerCase().includes(q)
    );
  });
};

const compareAllocationRows = (a, b, sortBy) => {
  if (sortBy === 'allocationDate') {
    return (
      new Date(a.allocationDate || 0).getTime() -
      new Date(b.allocationDate || 0).getTime()
    );
  }
  return String(a[sortBy] || '').localeCompare(String(b[sortBy] || ''), undefined, {
    numeric: true,
    sensitivity: 'base',
  });
};

const sortAllocationRows = (rows, sortBy, sortOrder) =>
  [...rows].sort((a, b) => {
    const result = compareAllocationRows(a, b, sortBy);
    return sortOrder === 'desc' ? -result : result;
  });

export function AllocationsPage() {
  const { isAdmin, isManager, isStaff } = useAuth();
  const canManage = isAdmin || isManager;
  const [allocations, setAllocations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [roleFilter, setRoleFilter] = useState('all');
  const [deviceFilter, setDeviceFilter] = useState('all');
  const [makeFilter, setMakeFilter] = useState('all');
  const [sortBy, setSortBy] = useState('allocationDate');
  const [sortOrder, setSortOrder] = useState('desc');
  const [showFilters, setShowFilters] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showViewModal, setShowViewModal] = useState(false);
  const [selectedRow, setSelectedRow] = useState(null);
  const [openMenuId, setOpenMenuId] = useState(null);
  const [menuPosition, setMenuPosition] = useState(null);
  const bulkResetKey = `${searchTerm}-${statusFilter}-${roleFilter}-${deviceFilter}-${makeFilter}`;

  const closeActionMenu = useCallback(() => {
    setOpenMenuId(null);
    setMenuPosition(null);
  }, []);

  const toggleActionMenu = useCallback((allocationId, event) => {
    if (openMenuId === allocationId) {
      setOpenMenuId(null);
      setMenuPosition(null);
      return;
    }

    const rect = event.currentTarget.getBoundingClientRect();
    const menuHeight = 200;
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpward = spaceBelow < menuHeight && rect.top > menuHeight;

    setMenuPosition({
      top: openUpward ? undefined : rect.bottom + 4,
      bottom: openUpward ? window.innerHeight - rect.top + 4 : undefined,
      right: Math.max(8, window.innerWidth - rect.right),
    });
    setOpenMenuId(allocationId);
  }, [openMenuId]);

  // Keyboard navigation for action menu
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (openMenuId && e.key === 'Escape') {
        closeActionMenu();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [closeActionMenu, openMenuId]);

  const activeFilterCount = useMemo(
    () =>
      [
        searchTerm.trim() ? 1 : 0,
        statusFilter !== 'all' ? 1 : 0,
        roleFilter !== 'all' ? 1 : 0,
        deviceFilter !== 'all' ? 1 : 0,
        makeFilter !== 'all' ? 1 : 0,
      ].reduce((sum, value) => sum + value, 0),
    [searchTerm, statusFilter, roleFilter, deviceFilter, makeFilter]
  );

  const hasActiveFilters = activeFilterCount > 0;

  const clearFilters = useCallback(() => {
    setSearchTerm('');
    setStatusFilter('all');
    setRoleFilter('all');
    setDeviceFilter('all');
    setMakeFilter('all');
    setSortBy('allocationDate');
    setSortOrder('desc');
  }, []);

  const handleHeaderSort = useCallback(
    (key) => {
      if (sortBy === key) {
        setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
      } else {
        setSortBy(key);
        setSortOrder(key === 'allocationDate' ? 'desc' : 'asc');
      }
    },
    [sortBy]
  );

  const allRows = useMemo(() => buildAllocationRows(allocations), [allocations]);

  const roleOptions = useMemo(
    () => distinctRowOptions(allRows, 'role', 'All roles'),
    [allRows]
  );
  const deviceOptions = useMemo(
    () => distinctRowOptions(allRows, 'device', 'All devices'),
    [allRows]
  );
  const makeOptions = useMemo(
    () => distinctRowOptions(allRows, 'monitorMake', 'All monitor makes'),
    [allRows]
  );

  const allocationRows = useMemo(
    () =>
      sortAllocationRows(
        filterAllocationRows(allRows, {
          searchTerm,
          statusFilter,
          roleFilter,
          deviceFilter,
          makeFilter,
        }),
        sortBy,
        sortOrder
      ),
    [allRows, searchTerm, statusFilter, roleFilter, deviceFilter, makeFilter, sortBy, sortOrder]
  );

  const filteredAllocations = useMemo(() => {
    const visibleIds = new Set(allocationRows.flatMap((row) => row.allocationIds));
    return allocations.filter((allocation) => visibleIds.has(allocation._id));
  }, [allocations, allocationRows]);

  const selection = useBulkSelection(
    filteredAllocations,
    (allocation) => allocation._id,
    bulkResetKey
  );
  const { toggle, isSelected, selectMany } = selection;

  const isRowSelected = useCallback(
    (row) => row.allocationIds.length > 0 && row.allocationIds.every((id) => isSelected(id)),
    [isSelected]
  );

  const toggleRowSelection = useCallback(
    (row) => {
      if (isRowSelected(row)) {
        row.allocationIds.forEach((id) => {
          if (isSelected(id)) toggle(id);
        });
      } else {
        selectMany(row.allocationIds);
      }
    },
    [isRowSelected, isSelected, selectMany, toggle]
  );

  const loadAllocations = useCallback(async () => {
    try {
      setLoading(true);
      const response = await allocationsAPI.getAll({ sortBy: 'createdAt', sortOrder: 'desc' });
      setAllocations(response.data.allocations || []);
    } catch (error) {
      console.error('Failed to load allocations:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  const bulkConfig = useMemo(
    () => createAllocationsBulkConfig({ allocationsAPI, onComplete: loadAllocations }),
    [loadAllocations]
  );

  const fetchAllMatchingAllocations = useCallback(async () => {
    const response = await allocationsAPI.getAll({ sortBy: 'createdAt', sortOrder: 'desc' });
    const list = response.data.allocations || [];
    const rows = sortAllocationRows(
      filterAllocationRows(buildAllocationRows(list), {
        searchTerm,
        statusFilter,
        roleFilter,
        deviceFilter,
        makeFilter,
      }),
      sortBy,
      sortOrder
    );
    const visibleIds = new Set(rows.flatMap((row) => row.allocationIds));
    return list.filter((allocation) => visibleIds.has(allocation._id));
  }, [searchTerm, statusFilter, roleFilter, deviceFilter, makeFilter, sortBy, sortOrder]);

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

  const getDeviceCode = (allocation) =>
    allocation.item?.bylineDeviceId ||
    allocation.item?.deviceId ||
    allocation.itemCode ||
    '—';

  const getSerialNumber = (allocation) =>
    allocation.item?.serialNumber ||
    allocation.item?.specifications?.['Source Serial Number'] ||
    '—';

  const getDeviceType = (allocation) =>
    allocation.item?.deviceType ||
    allocation.item?.category ||
    allocation.itemType ||
    '—';

  const renderSortHeader = (label, key) => {
    const isActive = sortBy === key;
    const Icon = isActive ? (sortOrder === 'asc' ? ArrowUp : ArrowDown) : ArrowUpDown;
    return (
      <th key={key} className="whitespace-nowrap px-3 py-2.5" aria-sort={isActive ? (sortOrder === 'asc' ? 'ascending' : 'descending') : undefined}>
        <button
          type="button"
          onClick={() => handleHeaderSort(key)}
          className={`inline-flex items-center gap-1 uppercase tracking-wide transition-colors hover:text-charcoal-800 ${
            isActive ? 'font-semibold text-charcoal-800' : 'font-medium text-charcoal-500'
          }`}
          aria-label={`Sort by ${label}${isActive ? `, currently ${sortOrder === 'asc' ? 'ascending' : 'descending'}` : ''}`}
          title={`Sort by ${label}`}
        >
          <span>{label}</span>
          <Icon className={`h-3.5 w-3.5 ${isActive ? '' : 'opacity-40'}`} />
        </button>
      </th>
    );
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
        <div className="flex flex-wrap items-center gap-2">
          {canManage && (
            <>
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
            </>
          )}
          <button
            type="button"
            onClick={() => setShowFilters((prev) => !prev)}
            className={`btn relative px-2.5 ${showFilters ? 'btn-secondary' : 'btn-outline'}`}
            aria-expanded={showFilters}
            aria-controls="allocations-filter-section"
            aria-label={showFilters ? 'Hide filters, sorting and bulk actions' : 'Show filters, sorting and bulk actions'}
            title={showFilters ? 'Hide filters, sorting & bulk' : 'Show filters, sorting & bulk'}
          >
            <MoreVertical className="h-4 w-4" />
            {hasActiveFilters ? (
              <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary-700 px-1 text-[10px] font-semibold text-white">
                {activeFilterCount}
              </span>
            ) : selection.selectedCount > 0 ? (
              <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-primary-700 ring-2 ring-surface" />
            ) : null}
          </button>
        </div>
      }
    >
      <div className="space-y-3">
        {showFilters && (
          <Card padding={false} className="overflow-hidden">
            <div id="allocations-filter-section">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-surface-border bg-surface-muted/50 px-4 py-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-surface-raised text-charcoal-600 shadow-sm">
                    <SlidersHorizontal className="h-4 w-4" />
                  </span>
                  <div>
                    <h2 className="text-sm font-semibold text-charcoal-800">Filters, sorting &amp; bulk</h2>
                    <p className="text-xs text-charcoal-500">
                      Showing {allocationRows.length} of {allRows.length} rows
                      {hasActiveFilters ? ` · ${activeFilterCount} filter${activeFilterCount === 1 ? '' : 's'} active` : ''}
                      {selection.selectedCount > 0 ? ` · ${selection.selectedCount} selected` : ''}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                    onClick={clearFilters}
                    disabled={!hasActiveFilters && sortBy === 'allocationDate' && sortOrder === 'desc'}
                  >
                    Clear all
                  </Button>
                  <button
                    type="button"
                    onClick={() => setShowFilters(false)}
                    className="rounded-lg p-1.5 text-charcoal-500 transition-colors hover:bg-surface-muted hover:text-charcoal-700"
                    aria-label="Hide filters, sorting and bulk actions"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <CardContent className="space-y-4 p-4">
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                  <div className="md:col-span-2 xl:col-span-1">
                    <Input
                      label="Search"
                      placeholder="User, device ID, serial, make, processor…"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                    />
                  </div>
                  <Select
                    label="Role"
                    placeholder={null}
                    value={roleFilter}
                    onChange={(e) => setRoleFilter(e.target.value)}
                    options={roleOptions}
                  />
                  <Select
                    label="Device"
                    placeholder={null}
                    value={deviceFilter}
                    onChange={(e) => setDeviceFilter(e.target.value)}
                    options={deviceOptions}
                  />
                  <Select
                    label="Monitor make"
                    placeholder={null}
                    value={makeFilter}
                    onChange={(e) => setMakeFilter(e.target.value)}
                    options={makeOptions}
                  />
                  <Select
                    label="Sort by"
                    placeholder={null}
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    options={[
                      { value: 'allocationDate', label: 'Allocation date' },
                      { value: 'employeeName', label: 'Employee name' },
                      { value: 'employeeCode', label: 'Employee code' },
                      { value: 'deviceId', label: 'Device ID' },
                      { value: 'role', label: 'Role' },
                      { value: 'device', label: 'Device' },
                      { value: 'monitorMake', label: 'Monitor make' },
                      { value: 'monitorSerial', label: 'Monitor serial' },
                      { value: 'keyboardSerial', label: 'KB serial' },
                      { value: 'mouseSerial', label: 'Mouse serial' },
                      { value: 'cpuSerial', label: 'CPU serial' },
                      { value: 'status', label: 'Status' },
                    ]}
                  />
                  <Select
                    label="Sort order"
                    placeholder={null}
                    value={sortOrder}
                    onChange={(e) => setSortOrder(e.target.value)}
                    options={[
                      { value: 'asc', label: 'Ascending' },
                      { value: 'desc', label: 'Descending' },
                    ]}
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium uppercase tracking-wide text-charcoal-500">Status</span>
                  {[
                    { value: 'all', label: 'All' },
                    { value: 'active', label: 'Active' },
                    { value: 'returned', label: 'Returned' },
                    { value: 'overdue', label: 'Overdue' },
                    { value: 'cancelled', label: 'Cancelled' },
                  ].map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setStatusFilter(option.value)}
                      aria-pressed={statusFilter === option.value}
                      className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                        statusFilter === option.value
                          ? 'border-charcoal-700 bg-charcoal-700 text-white'
                          : 'border-surface-border bg-surface-raised text-charcoal-600 hover:bg-surface-muted'
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                  <span className="ml-auto hidden text-xs text-charcoal-400 sm:block">
                    Tip: click any table heading to sort by that column.
                  </span>
                </div>
              </CardContent>

              {canManage && filteredAllocations.length > 0 && (
                <div className="border-t border-surface-border">
                  <IntelligentBulkPanel
                    embedded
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
                </div>
              )}
            </div>
          </Card>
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
              hasActiveFilters
                ? 'Try adjusting or clearing your filters'
                : isStaff
                  ? 'No allocations have been made yet'
                  : 'No items are currently allocated to you'
            }
            action={
              hasActiveFilters
                ? { label: 'Clear filters', onClick: clearFilters }
                : canManage && {
                    label: 'Add Allocation',
                    onClick: () => setShowCreateModal(true),
                  }
            }
          />
        ) : (
          <Card padding={false}>
            <div className="overflow-x-auto">
              <table className="min-w-max w-full divide-y divide-surface-border text-sm">
                <thead>
                  <tr className="bg-surface-muted text-left text-xs">
                    {canManage && <th className="px-3 py-2.5"> </th>}
                    {renderSortHeader('Device ID', 'deviceId')}
                    {renderSortHeader('Employee Code', 'employeeCode')}
                    {renderSortHeader('Employee Name', 'employeeName')}
                    {renderSortHeader('Role', 'role')}
                    {renderSortHeader('Device', 'device')}
                    {renderSortHeader('Monitor make', 'monitorMake')}
                    {renderSortHeader('Monitor Serial No', 'monitorSerial')}
                    {renderSortHeader('Keyboard make', 'keyboardMake')}
                    {renderSortHeader('KB Serial No', 'keyboardSerial')}
                    {renderSortHeader('Mouse make', 'mouseMake')}
                    {renderSortHeader('Mouse Serial No', 'mouseSerial')}
                    {renderSortHeader('CPU Box', 'cpuBox')}
                    {renderSortHeader('CPU Serial No', 'cpuSerial')}
                    {renderSortHeader('Processor', 'processor')}
                    {renderSortHeader('GPU', 'gpu')}
                    {renderSortHeader('RAM', 'ram')}
                    {renderSortHeader('HDD', 'hdd')}
                    {renderSortHeader('Status', 'status')}
                    {canManage && (
                      <th className="whitespace-nowrap px-3 py-2.5 font-medium uppercase tracking-wide text-charcoal-500">
                        Actions
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-border bg-surface-raised">
                  {allocationRows.map((row) => (
                    <tr key={row.id} className="hover:bg-surface-muted/40">
                      {canManage && (
                        <td className="px-3 py-2">
                          <SelectableCheckbox
                            checked={isRowSelected(row)}
                            onChange={() => toggleRowSelection(row)}
                            label={`Select ${row.employeeName}`}
                          />
                        </td>
                      )}
                      <td className="whitespace-nowrap px-3 py-2 font-medium text-charcoal-800">
                        {row.deviceId}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2">{row.employeeCode}</td>
                      <td className="whitespace-nowrap px-3 py-2">{row.employeeName}</td>
                      <td className="whitespace-nowrap px-3 py-2">{row.role}</td>
                      <td className="whitespace-nowrap px-3 py-2">{row.device}</td>
                      <td className={`whitespace-nowrap px-3 py-2 ${MAKE_CELL}`}>{row.monitorMake}</td>
                      <td className="whitespace-nowrap px-3 py-2">{row.monitorSerial}</td>
                      <td className={`whitespace-nowrap px-3 py-2 ${MAKE_CELL}`}>{row.keyboardMake}</td>
                      <td className="whitespace-nowrap px-3 py-2">{row.keyboardSerial}</td>
                      <td className={`whitespace-nowrap px-3 py-2 ${MAKE_CELL}`}>{row.mouseMake}</td>
                      <td className="whitespace-nowrap px-3 py-2">{row.mouseSerial}</td>
                      <td className={`whitespace-nowrap px-3 py-2 ${MAKE_CELL}`}>{row.cpuBox}</td>
                      <td className="whitespace-nowrap px-3 py-2">{row.cpuSerial}</td>
                      <td className="max-w-[220px] truncate px-3 py-2" title={row.processor}>
                        {row.processor}
                      </td>
                      <td className="max-w-[160px] truncate px-3 py-2" title={row.gpu}>
                        {row.gpu}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2">{row.ram}</td>
                      <td className="whitespace-nowrap px-3 py-2">{row.hdd}</td>
                      <td className="whitespace-nowrap px-3 py-2">
                        <Badge variant={getStatusColor(row.status)} size="sm">
                          {row.status}
                        </Badge>
                      </td>
                      {canManage && (
                        <td className="whitespace-nowrap px-3 py-2">
                          <div className="relative">
                            <Button
                              variant="outline"
                              size="sm"
                              leftIcon={<MoreVertical className="h-4 w-4" />}
                              onClick={(event) => toggleActionMenu(row.id, event)}
                              aria-expanded={openMenuId === row.id}
                              aria-haspopup="menu"
                              aria-label={`Actions for ${row.employeeName}`}
                            >
                              Actions
                            </Button>
                            {openMenuId === row.id && menuPosition && (
                              <>
                                <div
                                  className="fixed inset-0 z-40"
                                  onClick={closeActionMenu}
                                  aria-hidden="true"
                                />
                                <div
                                  className="fixed z-50 w-48 rounded-lg border border-surface-border bg-surface-raised shadow-lg"
                                  style={{
                                    top: menuPosition.top,
                                    bottom: menuPosition.bottom,
                                    right: menuPosition.right,
                                  }}
                                  role="menu"
                                  aria-label="Allocation actions"
                                >
                                  <button
                                    role="menuitem"
                                    className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm text-charcoal-700 hover:bg-surface-muted transition-colors"
                                    onClick={() => {
                                      setSelectedRow(row);
                                      setShowViewModal(true);
                                      closeActionMenu();
                                    }}
                                  >
                                    <Eye className="h-4 w-4" />
                                    View Details
                                  </button>
                                  <button
                                    role="menuitem"
                                    className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm text-charcoal-700 hover:bg-surface-muted transition-colors"
                                    onClick={() => {
                                      setSelectedRow(row);
                                      setShowEditModal(true);
                                      closeActionMenu();
                                    }}
                                  >
                                    <Edit className="h-4 w-4" />
                                    Edit
                                  </button>
                                  {(row.status === 'active' || row.status === 'overdue') && (
                                    <button
                                      role="menuitem"
                                      className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm text-charcoal-700 hover:bg-surface-muted transition-colors"
                                      onClick={async () => {
                                        closeActionMenu();
                                        if (
                                          !confirm(
                                            `Mark all ${row.componentCount} assets for ${row.employeeName} as returned?`
                                          )
                                        ) {
                                          return;
                                        }
                                        try {
                                          for (const allocation of row.allocations) {
                                            if (
                                              allocation.status === 'active' ||
                                              allocation.status === 'overdue'
                                            ) {
                                              await allocationsAPI.returnItem(allocation._id, {
                                                returnNotes: 'Returned from allocations page',
                                                condition: 'good',
                                              });
                                            }
                                          }
                                          loadAllocations();
                                        } catch (error) {
                                          alert(
                                            error.response?.data?.message ||
                                              'Failed to return allocation row'
                                          );
                                        }
                                      }}
                                    >
                                      <GitBranch className="h-4 w-4" />
                                      Return row
                                    </button>
                                  )}
                                  <button
                                    role="menuitem"
                                    className="flex w-full items-center gap-2 rounded-b-lg px-4 py-2 text-left text-sm text-danger-600 transition-colors hover:bg-danger-50"
                                    onClick={async () => {
                                      closeActionMenu();
                                      if (
                                        !confirm(
                                          `Delete all ${row.componentCount} allocations for ${row.employeeName}? Assigned assets will be freed.`
                                        )
                                      ) {
                                        return;
                                      }
                                      try {
                                        await allocationsAPI.bulkDelete(row.allocationIds);
                                        loadAllocations();
                                      } catch (error) {
                                        alert(
                                          error.response?.data?.msg ||
                                            error.response?.data?.message ||
                                            'Failed to delete allocation row'
                                        );
                                      }
                                    }}
                                  >
                                    <Trash2 className="h-4 w-4" />
                                    Delete row
                                  </button>
                                </div>
                              </>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-surface-border px-4 py-2 text-xs text-charcoal-500">
              <span>
                Showing {allocationRows.length} of {allRows.length} employee row
                {allRows.length === 1 ? '' : 's'} ({filteredAllocations.length} asset
                allocation{filteredAllocations.length === 1 ? '' : 's'})
              </span>
              <span>
                Sorted by{' '}
                <span className="font-medium text-charcoal-700">
                  {sortBy === 'allocationDate'
                    ? 'Allocation date'
                    : sortBy.replace(/([A-Z])/g, ' $1')}
                </span>{' '}
                ({sortOrder === 'asc' ? 'ascending' : 'descending'})
                {hasActiveFilters ? ` · ${activeFilterCount} filter${activeFilterCount === 1 ? '' : 's'} active` : ''}
              </span>
            </div>
          </Card>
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

      {showEditModal && selectedRow && (
        <EditAllocationRowModal
          row={selectedRow}
          onClose={() => {
            setShowEditModal(false);
            setSelectedRow(null);
          }}
          onSuccess={() => {
            setShowEditModal(false);
            setSelectedRow(null);
            loadAllocations();
          }}
          onDelete={async () => {
            if (
              !confirm(
                `Delete all ${selectedRow.componentCount} allocations for ${selectedRow.employeeName}? Assigned assets will be freed.`
              )
            ) {
              return;
            }
            try {
              await allocationsAPI.bulkDelete(selectedRow.allocationIds);
              setShowEditModal(false);
              setSelectedRow(null);
              loadAllocations();
            } catch (error) {
              alert(
                error.response?.data?.msg ||
                  error.response?.data?.message ||
                  'Failed to delete allocation row'
              );
            }
          }}
        />
      )}

      {showViewModal && selectedRow && (
        <ViewAllocationRowModal
          row={selectedRow}
          getStatusColor={getStatusColor}
          onClose={() => {
            setShowViewModal(false);
            setSelectedRow(null);
          }}
        />
      )}
    </PageLayout>
  );
}

function ImportAllocationsModal({ onClose, onImported }) {
  const [file, setFile] = useState(null);
  const [replaceExisting, setReplaceExisting] = useState(false);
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
      const response = await allocationsAPI.importExcel(file, {
        replace: replaceExisting,
      });
      setResult(response.data.result);
      if (
        response.data.result?.allocationsCreated > 0 ||
        response.data.result?.allocationsReplaced > 0
      ) {
        onImported();
      }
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
          Upload a workbook with an <strong>Asset Allocation</strong> sheet. Employee
          rows are mapped to individual inventory assets by serial number (monitor,
          keyboard, mouse, CPU) and Byline Device ID / device code. Matched inventory
          is marked Assigned and listed in the allocations grid. New users receive
          the initial password <strong>BYL@2026</strong>.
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

        <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-surface-border bg-surface-raised px-3 py-3">
          <input
            type="checkbox"
            checked={replaceExisting}
            onChange={(event) => setReplaceExisting(event.target.checked)}
            className="mt-1 h-4 w-4 rounded border-surface-border text-charcoal-800 focus:ring-charcoal-500"
          />
          <span className="text-sm text-charcoal-700">
            <span className="font-medium text-charcoal-900">Replace existing allocations</span>
            <span className="mt-0.5 block text-charcoal-500">
              Clear current active allocations for employees in this file, return those
              assets to Available, then import the workbook as the new assignment set.
            </span>
          </span>
        </label>

        {replaceExisting && (
          <div className="rounded-lg border border-warning-200 bg-warning-50 px-3 py-2 text-sm text-warning-800">
            Replace mode will remove existing active allocations for matching employees
            before importing.
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-700">
            {error}
          </div>
        )}

        {result && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              {[
                ['Rows', result.totalRows],
                ['Users created', result.usersCreated],
                ['Items assigned', result.itemsAssigned ?? result.systemsCreated],
                ['Allocations', result.allocationsCreated],
                ['Replaced', result.allocationsReplaced || 0],
                ['Skipped', result.skipped?.length || 0],
              ].map(([label, value]) => (
                <div key={label} className="rounded-lg bg-surface-muted p-3">
                  <p className="text-lg font-semibold text-charcoal-800">{value}</p>
                  <p className="text-xs text-charcoal-500">{label}</p>
                </div>
              ))}
            </div>

            {result.errors?.length > 0 && (
              <div className="max-h-64 overflow-y-auto rounded-lg border border-warning-200">
                <div className="flex items-center gap-2 bg-warning-50 px-3 py-2 text-sm font-medium text-warning-800">
                  <AlertTriangle className="h-4 w-4" />
                  {result.errors.length} rows need attention
                </div>
                <ul className="divide-y divide-warning-100 text-sm">
                  {result.errors.map((rowError, index) => (
                    <li key={`${rowError.row}-${index}`} className="px-3 py-2 text-charcoal-700">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="font-medium text-charcoal-900">
                          Row {rowError.row}
                        </span>
                        {rowError.referenceCode && (
                          <span className="text-xs text-charcoal-500">
                            Emp: {rowError.referenceCode}
                          </span>
                        )}
                        {rowError.device && (
                          <span className="rounded bg-warning-100 px-1.5 py-0.5 text-xs font-medium text-warning-800">
                            {rowError.device}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-charcoal-700">{rowError.message}</p>
                      {(rowError.serial || rowError.deviceCode) && (
                        <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-charcoal-500">
                          {rowError.serial && (
                            <span>
                              Serial:{' '}
                              <span className="font-mono text-charcoal-800">
                                {rowError.serial}
                              </span>
                            </span>
                          )}
                          {rowError.deviceCode && (
                            <span>
                              Device code:{' '}
                              <span className="font-mono text-charcoal-800">
                                {rowError.deviceCode}
                              </span>
                            </span>
                          )}
                        </div>
                      )}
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
            {replaceExisting ? 'Replace & Import' : 'Import'}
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

function DetailField({ label, value }) {
  return (
    <div>
      <label className="label">{label}</label>
      <p className="text-charcoal-800 break-words">{value || '—'}</p>
    </div>
  );
}

function ViewAllocationRowModal({ row, getStatusColor, onClose }) {
  const formatDate = (dateString) => {
    if (!dateString) return '—';
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  };

  return (
    <Modal isOpen onClose={onClose} title="Allocation Row Details" size="xl">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-3">
          <Badge variant={getStatusColor(row.status)}>{row.status}</Badge>
          <span className="text-sm text-charcoal-500">
            {row.componentCount} linked asset
            {row.componentCount === 1 ? '' : 's'}
          </span>
          <span className="text-sm text-charcoal-500">
            Allocated {formatDate(row.allocationDate)}
          </span>
        </div>

        <div>
          <h4 className="mb-3 font-semibold text-charcoal-800">Employee / Workstation</h4>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <DetailField label="Device ID" value={row.deviceId} />
            <DetailField label="Employee Code" value={row.employeeCode} />
            <DetailField label="Employee Name" value={row.employeeName} />
            <DetailField label="Role" value={row.role} />
            <DetailField label="Device" value={row.device} />
          </div>
        </div>

        <div className="border-t border-surface-border pt-4">
          <h4 className="mb-3 font-semibold text-charcoal-800">Components</h4>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <DetailField label="Monitor make" value={row.monitorMake} />
            <DetailField label="Monitor Serial No" value={row.monitorSerial} />
            <DetailField label="Keyboard make" value={row.keyboardMake} />
            <DetailField label="KB Serial No" value={row.keyboardSerial} />
            <DetailField label="Mouse make" value={row.mouseMake} />
            <DetailField label="Mouse Serial No" value={row.mouseSerial} />
            <DetailField label="CPU Box" value={row.cpuBox} />
            <DetailField label="CPU Serial No" value={row.cpuSerial} />
          </div>
        </div>

        <div className="border-t border-surface-border pt-4">
          <h4 className="mb-3 font-semibold text-charcoal-800">Specifications</h4>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <DetailField label="Processor" value={row.processor} />
            <DetailField label="GPU" value={row.gpu} />
            <DetailField label="RAM" value={row.ram} />
            <DetailField label="HDD" value={row.hdd} />
          </div>
        </div>

        <div className="border-t border-surface-border pt-4">
          <h4 className="mb-3 font-semibold text-charcoal-800">Linked Assets</h4>
          <div className="overflow-x-auto rounded-lg border border-surface-border">
            <table className="min-w-full divide-y divide-surface-border text-sm">
              <thead className="bg-surface-muted">
                <tr>
                  <th className="px-3 py-2 text-left text-xs font-medium uppercase text-charcoal-500">
                    Component
                  </th>
                  <th className="px-3 py-2 text-left text-xs font-medium uppercase text-charcoal-500">
                    Device Code
                  </th>
                  <th className="px-3 py-2 text-left text-xs font-medium uppercase text-charcoal-500">
                    Serial
                  </th>
                  <th className="px-3 py-2 text-left text-xs font-medium uppercase text-charcoal-500">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-border">
                {row.allocations.map((allocation) => (
                  <tr key={allocation._id}>
                    <td className="px-3 py-2">
                      {allocation.componentKind ||
                        allocation.itemName ||
                        allocation.itemType ||
                        '—'}
                    </td>
                    <td className="px-3 py-2">
                      {allocation.item?.bylineDeviceId ||
                        allocation.itemCode ||
                        '—'}
                    </td>
                    <td className="px-3 py-2">
                      {allocation.item?.serialNumber || '—'}
                    </td>
                    <td className="px-3 py-2">
                      <Badge variant={getStatusColor(allocation.status)} size="sm">
                        {allocation.status}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function EditAllocationRowModal({ row, onClose, onSuccess, onDelete }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [formData, setFormData] = useState({
    status: row.status || 'active',
    purpose: row.primary?.purpose || 'Imported allocation',
    deviceId: row.deviceId === '—' ? '' : row.deviceId || '',
    employeeCode: row.employeeCode === '—' ? '' : row.employeeCode || '',
    employeeName: row.employeeName === 'Unknown' ? '' : row.employeeName || '',
    role: row.role === '—' ? '' : row.role || '',
    device: row.device === '—' ? '' : row.device || '',
    monitorMake: row.monitorMake === '—' ? '' : row.monitorMake || '',
    monitorSerial: row.monitorSerial === '—' ? '' : row.monitorSerial || '',
    keyboardMake: row.keyboardMake === '—' ? '' : row.keyboardMake || '',
    keyboardSerial: row.keyboardSerial === '—' ? '' : row.keyboardSerial || '',
    mouseMake: row.mouseMake === '—' ? '' : row.mouseMake || '',
    mouseSerial: row.mouseSerial === '—' ? '' : row.mouseSerial || '',
    cpuBox: row.cpuBox === '—' ? '' : row.cpuBox || '',
    cpuSerial: row.cpuSerial === '—' ? '' : row.cpuSerial || '',
    processor: row.processor === '—' ? '' : row.processor || '',
    gpu: row.gpu === '—' ? '' : row.gpu || '',
    ram: row.ram === '—' ? '' : row.ram || '',
    hdd: row.hdd === '—' ? '' : row.hdd || '',
  });

  const setField = (key, value) => setFormData((prev) => ({ ...prev, [key]: value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const sourceDetails = {
        'Device ID': formData.deviceId,
        'Employee Code': formData.employeeCode,
        'Employee Name': formData.employeeName,
        Role: formData.role,
        Device: formData.device,
        'Monitor make': formData.monitorMake,
        'Monitor Serial No': formData.monitorSerial,
        'Keyboard make': formData.keyboardMake,
        'KB Serial No': formData.keyboardSerial,
        'Mouse make': formData.mouseMake,
        'Mouse Serial No': formData.mouseSerial,
        'CPU Box': formData.cpuBox,
        'CPU Serial No': formData.cpuSerial,
        Processor: formData.processor,
        GPU: formData.gpu,
        RAM: formData.ram,
        HDD: formData.hdd,
      };

      await allocationsAPI.bulkUpdate(row.allocationIds, {
        status: formData.status,
        purpose: formData.purpose,
        sourceDetails: Object.fromEntries(
          Object.entries(sourceDetails).filter(([, value]) => String(value || '').trim())
        ),
      });
      onSuccess();
    } catch (err) {
      setError(
        err.response?.data?.msg ||
          err.response?.data?.message ||
          'Failed to update allocation row'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal isOpen onClose={onClose} title="Edit Allocation Row" size="xl">
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-lg border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-700">
            {error}
          </div>
        )}

        <p className="text-sm text-charcoal-500">
          Editing the full Excel-style row for {row.employeeName} ({row.componentCount}{' '}
          linked assets).
        </p>

        <Select
          label="Status"
          value={formData.status}
          onChange={(e) => setField('status', e.target.value)}
          options={[
            { value: 'active', label: 'Active' },
            { value: 'returned', label: 'Returned' },
            { value: 'overdue', label: 'Overdue' },
            { value: 'cancelled', label: 'Cancelled' },
          ]}
        />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Input
            label="Device ID"
            value={formData.deviceId}
            onChange={(e) => setField('deviceId', e.target.value)}
          />
          <Input
            label="Employee Code"
            value={formData.employeeCode}
            onChange={(e) => setField('employeeCode', e.target.value)}
          />
          <Input
            label="Employee Name"
            value={formData.employeeName}
            onChange={(e) => setField('employeeName', e.target.value)}
          />
          <Input
            label="Role"
            value={formData.role}
            onChange={(e) => setField('role', e.target.value)}
          />
          <Input
            label="Device"
            value={formData.device}
            onChange={(e) => setField('device', e.target.value)}
          />
          <Input
            label="Monitor make"
            value={formData.monitorMake}
            onChange={(e) => setField('monitorMake', e.target.value)}
          />
          <Input
            label="Monitor Serial No"
            value={formData.monitorSerial}
            onChange={(e) => setField('monitorSerial', e.target.value)}
          />
          <Input
            label="Keyboard make"
            value={formData.keyboardMake}
            onChange={(e) => setField('keyboardMake', e.target.value)}
          />
          <Input
            label="KB Serial No"
            value={formData.keyboardSerial}
            onChange={(e) => setField('keyboardSerial', e.target.value)}
          />
          <Input
            label="Mouse make"
            value={formData.mouseMake}
            onChange={(e) => setField('mouseMake', e.target.value)}
          />
          <Input
            label="Mouse Serial No"
            value={formData.mouseSerial}
            onChange={(e) => setField('mouseSerial', e.target.value)}
          />
          <Input
            label="CPU Box"
            value={formData.cpuBox}
            onChange={(e) => setField('cpuBox', e.target.value)}
          />
          <Input
            label="CPU Serial No"
            value={formData.cpuSerial}
            onChange={(e) => setField('cpuSerial', e.target.value)}
          />
          <Input
            label="Processor"
            value={formData.processor}
            onChange={(e) => setField('processor', e.target.value)}
          />
          <Input
            label="GPU"
            value={formData.gpu}
            onChange={(e) => setField('gpu', e.target.value)}
          />
          <Input
            label="RAM"
            value={formData.ram}
            onChange={(e) => setField('ram', e.target.value)}
          />
          <Input
            label="HDD"
            value={formData.hdd}
            onChange={(e) => setField('hdd', e.target.value)}
          />
        </div>

        <Textarea
          label="Purpose"
          value={formData.purpose}
          onChange={(e) => setField('purpose', e.target.value)}
          rows={2}
        />

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <Button
            type="button"
            variant="danger"
            leftIcon={<Trash2 className="h-4 w-4" />}
            onClick={onDelete}
            disabled={loading}
          >
            Delete Row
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
