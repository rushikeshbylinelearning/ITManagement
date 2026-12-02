import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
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
  Search,
} from 'lucide-react';
import { allocationsAPI, usersAPI, inventoryAPI } from '@/services/api';
import { useAuth } from '@/contexts/AuthContext';
import { useBulkSelection } from '@/hooks/useBulkSelection';
import { useDragScroll } from '@/hooks/useDragScroll';
import { createAllocationsBulkConfig } from '@/bulk/pageBulkConfigs';
import { fetchAllPages } from '@/utils/fetchAllPages';

const apiError = (error, fallback) =>
  error?.response?.data?.msg ||
  error?.response?.data?.error ||
  error?.response?.data?.message ||
  fallback;

const asDetails = (value) => {
  if (!value) return {};
  if (value instanceof Map) return Object.fromEntries(value.entries());
  if (typeof value === 'object') return value;
  return {};
};

const ACTIVE_ROW_STATUSES = new Set(['active', 'overdue', 'partial-return']);

const pickDisplay = (...values) => {
  for (const value of values) {
    if (value == null) continue;
    const text = String(value).trim();
    if (text && text !== '—') return text;
  }
  return '—';
};

const PERIPHERAL_KINDS = new Set(['monitor', 'keyboard', 'mouse', 'mobile']);

const inferComponentKind = (allocation) => {
  const stored = allocation.componentKind
    ? String(allocation.componentKind).toLowerCase()
    : '';
  // Prefer live item type so older "other" allocations (e.g. Mobile) still map
  // into the correct column after Mobile support was added.
  const text = `${allocation.item?.deviceType || ''} ${allocation.item?.category || ''} ${allocation.itemName || ''} ${stored}`.toLowerCase();
  if (text.includes('monitor')) return 'monitor';
  if (text.includes('keyboard')) return 'keyboard';
  if (text.includes('mouse')) return 'mouse';
  if (
    text.includes('mobile') ||
    text.includes('phone') ||
    text.includes('smartphone') ||
    text.includes('iphone') ||
    text.includes('android')
  ) {
    return 'mobile';
  }
  if (text.includes('cpu') || text.includes('cabinet') || text.includes('desktop') || text.includes('laptop') || text.includes('all in one')) {
    return 'cpu';
  }
  if (text.includes('ups')) return 'ups';
  if (stored && stored !== 'other') return stored;
  return 'other';
};

const mergeSourceDetails = (items) => {
  const merged = {};
  const chronological = [...items].sort(
    (a, b) =>
      new Date(a.allocationDate || a.createdAt || 0) -
      new Date(b.allocationDate || b.createdAt || 0)
  );
  for (const item of chronological) {
    const details = asDetails(item.sourceDetails);
    for (const [key, value] of Object.entries(details)) {
      const text = String(value || '').trim();
      if (text) merged[key] = text;
    }
  }
  return merged;
};

const allocationGroupKey = (allocation) => {
  const userId = allocation.allocatedTo?._id || allocation.allocatedTo || 'unknown';
  // Active assignments for the same employee share one table row so new
  // devices fill columns (monitor/keyboard/…) instead of adding another row.
  // Replaced components stay on the same employee row so status can show "replaced".
  if (ACTIVE_ROW_STATUSES.has(allocation.status) || allocation.status === 'replaced') {
    return `EMP:${userId}`;
  }
  if (allocation.importRowKey) return allocation.importRowKey;
  if (allocation.importSource && allocation.sourceRow) {
    return `ROW:${allocation.importSource}:${userId}:${allocation.sourceRow}`;
  }
  return `SINGLE:${allocation._id}`;
};

const buildAllocationRows = (allocations) => {
  const groups = new Map();

  for (const allocation of allocations) {
    // Returned items/rows should not appear again as rows in Asset Allocation;
    // their history is preserved in each item's Assignment Trail in IT Inventory.
    if (allocation.status === 'returned') continue;
    const key = allocationGroupKey(allocation);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(allocation);
  }

  return [...groups.entries()].map(([key, items]) => {
    const sorted = [...items].sort(
      (a, b) => new Date(b.allocationDate || b.createdAt || 0) - new Date(a.allocationDate || a.createdAt || 0)
    );
    const primary = sorted[0];
    const details = mergeSourceDetails(sorted);
    const byKind = {};
    for (const item of sorted) {
      const kind = inferComponentKind(item);
      const existing = byKind[kind];
      if (!existing) {
        byKind[kind] = item;
        continue;
      }
      const existingActive = ACTIVE_ROW_STATUSES.has(existing.status);
      const itemActive = ACTIVE_ROW_STATUSES.has(item.status);
      if (itemActive && !existingActive) byKind[kind] = item;
    }

    const statuses = sorted.map((item) => item.status);
    const status = statuses.includes('overdue')
      ? 'overdue'
      : statuses.includes('active')
        ? 'active'
        : statuses.includes('returned')
          ? 'returned'
          : statuses.includes('replaced')
            ? 'replaced'
            : primary.status;

    const anyDeviceCode = sorted
      .map((item) => {
        const kind = inferComponentKind(item);
        if (PERIPHERAL_KINDS.has(kind)) return null;
        return item.item?.bylineDeviceId || item.item?.deviceId || item.itemCode || null;
      })
      .find(Boolean);

    return {
      id: key,
      allocationIds: sorted.map((item) => item._id),
      allocations: sorted,
      primary,
      status,
      allocationDate: primary.allocationDate || primary.createdAt,
      deviceId: pickDisplay(
        details['Device ID'],
        byKind.cpu?.item?.bylineDeviceId,
        byKind.cpu?.itemCode,
        anyDeviceCode,
        byKind.other?.itemCode,
        primary.itemCode
      ),
      employeeCode: pickDisplay(
        details['Employee Code'],
        primary.allocatedTo?.referenceCode,
        primary.allocatedTo?.employeeId
      ),
      employeeName: pickDisplay(
        details['Employee Name'],
        primary.allocatedTo?.name,
        primary.allocatedToName,
        'Unknown'
      ),
      role: pickDisplay(details.Role, primary.allocatedTo?.department),
      device: pickDisplay(
        details.Device,
        byKind.cpu?.item?.deviceType,
        byKind.cpu?.item?.category,
        byKind.other?.item?.deviceType,
        byKind.cpu ? 'DESKTOP' : null
      ),
      monitorMake: pickDisplay(details['Monitor make'], byKind.monitor?.item?.brand),
      monitorSerial: pickDisplay(
        details['Monitor Serial No'],
        byKind.monitor?.item?.serialNumber
      ),
      keyboardMake: pickDisplay(details['Keyboard make'], byKind.keyboard?.item?.brand),
      keyboardSerial: pickDisplay(
        details['KB Serial No'],
        byKind.keyboard?.item?.serialNumber
      ),
      mouseMake: pickDisplay(details['Mouse make'], byKind.mouse?.item?.brand),
      mouseSerial: pickDisplay(
        details['Mouse Serial No'],
        byKind.mouse?.item?.serialNumber
      ),
      mobileMake: pickDisplay(
        details['Mobile make'],
        details['Mobile Make'],
        byKind.mobile?.item?.brand,
        byKind.mobile?.itemName
      ),
      mobileSerial: pickDisplay(
        details['Mobile Serial No'],
        details['Mobile Serial Number'],
        byKind.mobile?.item?.serialNumber,
        byKind.mobile?.item?.bylineDeviceId,
        byKind.mobile?.itemCode
      ),
      cpuBox: pickDisplay(
        details['CPU Box'],
        byKind.cpu?.item?.brand,
        byKind.cpu?.itemName
      ),
      cpuSerial: pickDisplay(details['CPU Serial No'], byKind.cpu?.item?.serialNumber),
      processor: pickDisplay(
        details.Processor,
        byKind.cpu?.item?.specifications?.processor
      ),
      gpu: pickDisplay(
        details.GPU,
        byKind.cpu?.item?.specifications?.gpu,
        byKind.cpu?.item?.specifications?.['Graphic Card']
      ),
      ram: pickDisplay(details.RAM, byKind.cpu?.item?.specifications?.ram),
      hdd: pickDisplay(
        details.HDD,
        byKind.cpu?.item?.specifications?.storage,
        byKind.cpu?.item?.specifications?.hdd
      ),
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
  'mobileMake',
  'mobileSerial',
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
  const tableScrollRef = useDragScroll();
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
      case 'replaced':
        return 'warning';
      case 'overdue':
        return 'danger';
      case 'cancelled':
        return 'gray';
      default:
        return 'gray';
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
                    { value: 'replaced', label: 'Replaced' },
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
            <div
              ref={tableScrollRef}
              className="overflow-x-auto overscroll-x-contain select-none active:cursor-grabbing"
              style={{ WebkitOverflowScrolling: 'touch' }}
              title="Click and drag sideways to scroll"
            >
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
                    {renderSortHeader('Mobile make', 'mobileMake')}
                    {renderSortHeader('Mobile Serial No', 'mobileSerial')}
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
                    <tr
                      key={row.id}
                      className="cursor-pointer hover:bg-surface-muted/60"
                      title={`View details for ${row.employeeName}`}
                      onClick={(event) => {
                        if (
                          event.target.closest(
                            'button, a, input, label, [role="menuitem"], [role="checkbox"], [data-no-drag-scroll]'
                          )
                        ) {
                          return;
                        }
                        setSelectedRow(row);
                        setShowViewModal(true);
                        closeActionMenu();
                      }}
                    >
                      {canManage && (
                        <td className="px-3 py-2" data-no-drag-scroll>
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
                      <td className={`whitespace-nowrap px-3 py-2 ${MAKE_CELL}`}>{row.mobileMake}</td>
                      <td className="whitespace-nowrap px-3 py-2">{row.mobileSerial}</td>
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
                        <td className="whitespace-nowrap px-3 py-2" data-no-drag-scroll>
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
                Click a row to view details · Drag the table to scroll · Sorted by{' '}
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
          getStatusColor={getStatusColor}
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

            {result.skipped?.length > 0 && (
              <div className="rounded-lg border border-surface-border bg-surface-muted px-3 py-2 text-sm text-charcoal-700">
                {Object.entries(
                  result.skipped.reduce((counts, row) => {
                    const reason = row.message || 'Skipped';
                    counts[reason] = (counts[reason] || 0) + 1;
                    return counts;
                  }, {})
                ).map(([reason, count]) => (
                  <p key={reason}>
                    {count} skipped: {reason}
                  </p>
                ))}
                {!replaceExisting && (
                  <p className="mt-1 text-charcoal-500">
                    Turn on Replace existing allocations to clear those assignments and import this file again.
                  </p>
                )}
              </div>
            )}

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

const emptySlotSelections = () =>
  Object.fromEntries(EDIT_INVENTORY_SLOTS.map((slot) => [slot.kind, '']));

const cleanDetail = (value) => {
  const text = String(value || '').trim();
  if (!text || text === '—' || text === 'Unknown') return '';
  return text;
};

const toDateInputValue = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
};

function CreateAllocationModal({ onClose, onSuccess }) {
  const [users, setUsers] = useState([]);
  const [inventoryItems, setInventoryItems] = useState([]);
  const [existingAllocations, setExistingAllocations] = useState([]);
  const [loadingLists, setLoadingLists] = useState(true);
  const [loadingEmployee, setLoadingEmployee] = useState(false);
  const [listError, setListError] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [slotSearches, setSlotSearches] = useState({
    cpu: '',
    monitor: '',
    keyboard: '',
    mouse: '',
    mobile: '',
  });
  const [slotSelections, setSlotSelections] = useState(emptySlotSelections);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [formData, setFormData] = useState({
    allocatedTo: '',
    purpose: '',
    expectedReturnDate: '',
    deviceId: '',
    device: '',
    employeeCode: '',
    employeeName: '',
    role: '',
  });
  const employeeRequest = useRef(0);

  useEffect(() => {
    const load = async () => {
      setLoadingLists(true);
      setListError('');
      try {
        const [allUsers, allInventory] = await Promise.all([
          fetchAllPages(usersAPI.getAll, { sortBy: 'name', sortOrder: 'asc' }, { itemsKey: 'users' }),
          fetchAllPages(
            inventoryAPI.getAll,
            { sortBy: 'name', sortOrder: 'asc' },
            { itemsKey: 'items' }
          ),
        ]);

        setUsers(
          (allUsers || []).filter((user) => user.isActive !== false).sort((a, b) =>
            String(a.name || '').localeCompare(String(b.name || ''), undefined, {
              sensitivity: 'base',
            })
          )
        );
        setInventoryItems(allInventory || []);
      } catch (err) {
        console.error(err);
        setListError(apiError(err, 'Failed to load employees and inventory'));
      } finally {
        setLoadingLists(false);
      }
    };
    load();
  }, []);

  const setField = (key, value) => setFormData((prev) => ({ ...prev, [key]: value }));

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter((user) =>
      [user.name, user.fullName, user.referenceCode, user.employeeId, user.email, user.department]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(q))
    );
  }, [users, userSearch]);

  const activeByKind = useMemo(
    () => activeAllocationsByKind(existingAllocations),
    [existingAllocations]
  );

  const resolveSelectedItem = useCallback(
    (kind) => {
      const selectedId = slotSelections[kind];
      if (!selectedId) return null;
      const fromInventory = inventoryItems.find(
        (item) => String(item._id) === String(selectedId)
      );
      if (fromInventory) return fromInventory;
      const current = activeByKind[kind]?.item;
      if (current && String(current._id || current) === String(selectedId)) {
        return typeof current === 'object' ? current : null;
      }
      return null;
    },
    [slotSelections, inventoryItems, activeByKind]
  );

  const derivedByKind = useMemo(() => {
    const next = {};
    for (const slot of EDIT_INVENTORY_SLOTS) {
      next[slot.kind] = derivedFieldsFromInventoryItem(
        resolveSelectedItem(slot.kind),
        slot.kind
      );
    }
    return next;
  }, [resolveSelectedItem]);

  const detailFields = useMemo(() => {
    const cpu = derivedByKind.cpu || {};
    return [
      { label: 'Device ID', value: formData.deviceId },
      { label: 'Employee Code', value: formData.employeeCode },
      { label: 'Employee Name', value: formData.employeeName },
      { label: 'Role', value: formData.role },
      { label: 'Device', value: formData.device || cpu.device },
      { label: 'Monitor make', value: derivedByKind.monitor?.make },
      { label: 'Monitor Serial No', value: derivedByKind.monitor?.serial },
      { label: 'Keyboard make', value: derivedByKind.keyboard?.make },
      { label: 'KB Serial No', value: derivedByKind.keyboard?.serial },
      { label: 'Mouse make', value: derivedByKind.mouse?.make },
      { label: 'Mouse Serial No', value: derivedByKind.mouse?.serial },
      { label: 'Mobile make', value: derivedByKind.mobile?.make },
      { label: 'Mobile Serial No', value: derivedByKind.mobile?.serial },
      { label: 'CPU Box', value: cpu.make },
      { label: 'CPU Serial No', value: cpu.serial },
      { label: 'Processor', value: cpu.processor },
      { label: 'GPU', value: cpu.gpu },
      { label: 'RAM', value: cpu.ram },
      { label: 'HDD', value: cpu.hdd },
    ];
  }, [formData, derivedByKind]);

  const filledDetailCount = detailFields.filter((field) => cleanDetail(field.value)).length;
  const activeExistingCount = existingAllocations.filter((allocation) =>
    ACTIVE_ROW_STATUSES.has(allocation.status)
  ).length;

  const handleAssigneeChange = async (userId) => {
    const request = ++employeeRequest.current;
    const selected = users.find((user) => user._id === userId);
    setFormData((prev) => ({
      ...prev,
      allocatedTo: userId,
      employeeName: selected?.name || selected?.fullName || '',
      employeeCode: selected?.referenceCode || selected?.employeeId || '',
      role: selected?.department || '',
      deviceId: '',
      device: '',
      expectedReturnDate: '',
      purpose: '',
    }));
    setSlotSelections(emptySlotSelections());
    setExistingAllocations([]);
    setError('');

    if (!userId) return;

    setLoadingEmployee(true);
    try {
      const response = await allocationsAPI.getAll({ allocatedTo: userId });
      if (request !== employeeRequest.current) return;
      const allocations = response.data?.allocations || [];
      setExistingAllocations(allocations);

      const active = allocations.filter(
        (allocation) =>
          ACTIVE_ROW_STATUSES.has(allocation.status) || allocation.status === 'replaced'
      );
      const row = buildAllocationRows(active.length ? active : allocations)[0];
      const byKind = activeAllocationsByKind(allocations);
      const nextSlots = emptySlotSelections();
      for (const slot of EDIT_INVENTORY_SLOTS) {
        nextSlots[slot.kind] = inventoryItemId(byKind[slot.kind]) || '';
      }
      setSlotSelections(nextSlots);

      if (!row) return;
      const primary = row.primary || {};
      setFormData((prev) => ({
        ...prev,
        allocatedTo: userId,
        employeeName:
          cleanDetail(row.employeeName) || selected?.name || selected?.fullName || '',
        employeeCode:
          cleanDetail(row.employeeCode) ||
          selected?.referenceCode ||
          selected?.employeeId ||
          '',
        role: cleanDetail(row.role) || selected?.department || '',
        deviceId: cleanDetail(row.deviceId),
        device: cleanDetail(row.device),
        purpose: primary.purpose || '',
        expectedReturnDate: toDateInputValue(primary.expectedReturnDate),
      }));
    } catch (err) {
      if (request !== employeeRequest.current) return;
      setError(apiError(err, 'Failed to load this employee’s current allocation'));
    } finally {
      if (request === employeeRequest.current) setLoadingEmployee(false);
    }
  };

  const slotDetailValues = (kind) => {
    const derived = derivedByKind[kind] || {};
    if (kind === 'monitor') {
      return { 'Monitor make': derived.make, 'Monitor Serial No': derived.serial };
    }
    if (kind === 'keyboard') {
      return { 'Keyboard make': derived.make, 'KB Serial No': derived.serial };
    }
    if (kind === 'mouse') {
      return { 'Mouse make': derived.make, 'Mouse Serial No': derived.serial };
    }
    if (kind === 'mobile') {
      return { 'Mobile make': derived.make, 'Mobile Serial No': derived.serial };
    }
    return {
      'CPU Box': derived.make,
      'CPU Serial No': derived.serial,
      Processor: derived.processor,
      GPU: derived.gpu,
      RAM: derived.ram,
      HDD: derived.hdd,
    };
  };

  const buildSourceDetails = () => {
    // Keep details already stored on this employee's kit, then overlay what the form filled in.
    const merged = { ...mergeSourceDetails(existingAllocations) };
    const workstation = {
      'Employee Code': formData.employeeCode,
      'Employee Name': formData.employeeName,
      Role: formData.role,
      'Device ID': formData.deviceId,
      Device: formData.device,
    };

    for (const [key, value] of Object.entries(workstation)) {
      if (cleanDetail(value)) merged[key] = cleanDetail(value);
      else delete merged[key];
    }

    for (const slot of EDIT_INVENTORY_SLOTS) {
      const selectedId = slotSelections[slot.kind];
      const currentId = inventoryItemId(activeByKind[slot.kind]);
      const changed = Boolean(selectedId) && String(selectedId) !== String(currentId || '');
      if (!changed) continue;
      for (const [key, value] of Object.entries(slotDetailValues(slot.kind))) {
        if (cleanDetail(value)) merged[key] = cleanDetail(value);
        else delete merged[key];
      }
    }

    return merged;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    if (!formData.allocatedTo) {
      setError('Select an employee to assign this allocation to');
      setLoading(false);
      return;
    }

    const selectedSlots = EDIT_INVENTORY_SLOTS.filter((slot) => slotSelections[slot.kind]);
    if (!selectedSlots.length) {
      setError('Select at least one asset: monitor, keyboard, mouse, mobile, or CPU');
      setLoading(false);
      return;
    }

    try {
      const sourceDetails = buildSourceDetails();
      const replacedIds = new Set();

      for (const slot of EDIT_INVENTORY_SLOTS) {
        const selectedId = slotSelections[slot.kind];
        const current = activeByKind[slot.kind];
        const currentId = inventoryItemId(current);

        if (!selectedId || (currentId && String(selectedId) === String(currentId))) {
          continue;
        }

        if (currentId && String(selectedId) !== String(currentId)) {
          await allocationsAPI.replaceItem(current._id, {
            item: selectedId,
            componentKind: slot.kind,
            reason: `Replaced ${COMPONENT_KIND_LABELS[slot.kind] || slot.kind} from add allocation`,
            purpose: formData.purpose,
          });
          replacedIds.add(String(current._id));
          continue;
        }

        const item = resolveSelectedItem(slot.kind);
        await allocationsAPI.create({
          itemType: 'inventory',
          item: selectedId,
          itemModel: 'InventoryItem',
          itemName: item?.name,
          itemCode: item?.bylineDeviceId || item?.itemCode || item?.serialNumber,
          allocatedTo: formData.allocatedTo,
          allocatedToName: formData.employeeName,
          componentKind: slot.kind,
          quantity: 1,
          purpose: formData.purpose,
          expectedReturnDate: formData.expectedReturnDate || undefined,
          status: 'active',
          sourceDetails,
        });
      }

      const refreshed = await allocationsAPI.getAll({ allocatedTo: formData.allocatedTo });
      const idsToUpdate = (refreshed.data?.allocations || [])
        .filter((allocation) => ACTIVE_ROW_STATUSES.has(allocation.status))
        .map((allocation) => allocation._id)
        .filter((id) => !replacedIds.has(String(id)));

      if (idsToUpdate.length) {
        const updates = { purpose: formData.purpose, sourceDetails };
        if (formData.expectedReturnDate) {
          updates.expectedReturnDate = formData.expectedReturnDate;
        }
        await allocationsAPI.bulkUpdate(idsToUpdate, updates);
      }

      onSuccess();
    } catch (err) {
      setError(apiError(err, 'Failed to create allocation'));
    } finally {
      setLoading(false);
    }
  };

  const formatUserOption = (user) => ({
    value: user._id,
    label: `${user.name || user.fullName || 'User'} (${user.referenceCode || user.employeeId || user.email || 'no code'})`,
  });

  const selectedUser = users.find((user) => user._id === formData.allocatedTo);
  const userOptions = [
    ...filteredUsers.map(formatUserOption),
    ...(selectedUser && !filteredUsers.some((user) => user._id === selectedUser._id)
      ? [formatUserOption(selectedUser)]
      : []),
  ];

  const cpuDerived = derivedByKind.cpu || {};
  const peripheralSlots = EDIT_INVENTORY_SLOTS.filter((slot) => slot.section === 'peripherals');
  const mobileSlot = EDIT_INVENTORY_SLOTS.find((slot) => slot.section === 'mobile');
  const cpuSlot = EDIT_INVENTORY_SLOTS.find((slot) => slot.section === 'cpu');

  const isSlotReplacing = (kind) => {
    const selectedId = slotSelections[kind];
    const currentId = inventoryItemId(activeByKind[kind]);
    return Boolean(selectedId && currentId && String(selectedId) !== String(currentId));
  };

  const renderSlotPicker = (slot, extraDetails = []) => (
    <InventorySlotPicker
      key={slot.kind}
      label={COMPONENT_KIND_LABELS[slot.kind]}
      kind={slot.kind}
      selectedItemId={slotSelections[slot.kind] || ''}
      onSelect={(value) =>
        setSlotSelections((prev) => ({ ...prev, [slot.kind]: value }))
      }
      inventoryItems={inventoryItems}
      currentItem={activeByKind[slot.kind]?.item}
      selectedItem={resolveSelectedItem(slot.kind)}
      search={slotSearches[slot.kind] || ''}
      onSearchChange={(value) =>
        setSlotSearches((prev) => ({ ...prev, [slot.kind]: value }))
      }
      isReplacing={isSlotReplacing(slot.kind)}
      details={extraDetails}
    />
  );

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="Add Allocation"
      size="full"
      footer={
        <>
          <p className="mr-auto hidden text-xs text-charcoal-500 sm:block">
            {filledDetailCount} of {detailFields.length} details filled
          </p>
          <div className="flex gap-3">
            <Button type="button" variant="outline" onClick={onClose} disabled={loading}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="add-allocation-form"
              variant="primary"
              loading={loading}
              disabled={loadingLists || loadingEmployee || !users.length}
            >
              {activeExistingCount ? 'Save Allocation' : 'Create Allocation'}
            </Button>
          </div>
        </>
      }
    >
      <form id="add-allocation-form" onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <div className="rounded-lg border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-700">
            {error}
          </div>
        )}
        {listError && (
          <div className="rounded-lg border border-warning-200 bg-warning-50 px-4 py-3 text-sm text-warning-800">
            {listError}
          </div>
        )}

        <EditSection
          title="Assignment"
          description="Choose the employee. If they already have a kit, their current assets and workstation details load here so you can fill what is missing."
        >
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Input
              label="Search employees"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Filter by name, employee code, email…"
              disabled={loadingLists}
            />
            <Select
              label="Assign To"
              value={formData.allocatedTo}
              onChange={(e) => handleAssigneeChange(e.target.value)}
              required
              disabled={loadingLists}
              placeholder={
                loadingLists
                  ? 'Loading employees…'
                  : userOptions.length
                    ? 'Select employee'
                    : users.length
                      ? 'No employees match your search'
                      : 'No employees found'
              }
              options={userOptions}
            />
            <Input
              label="Expected Return Date"
              type="date"
              value={formData.expectedReturnDate}
              onChange={(e) => setField('expectedReturnDate', e.target.value)}
            />
          </div>
          {loadingEmployee && (
            <div className="mt-3 flex items-center gap-2 text-sm text-charcoal-500">
              <Spinner size="sm" />
              Loading this employee’s current allocation…
            </div>
          )}
          {activeExistingCount > 0 && !loadingEmployee && (
            <p className="mt-3 text-sm text-charcoal-600">
              This employee already has {activeExistingCount} linked asset
              {activeExistingCount === 1 ? '' : 's'}. Changing a selected item replaces the
              current one. Blank detail fields below are the ones still missing.
            </p>
          )}
        </EditSection>

        <EditSection
          title="Employee / Workstation"
          description="Workstation identity shown on the allocation row. Employee code, name, and role come from the selected user and can be corrected."
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <Input
              label="Device ID"
              value={formData.deviceId}
              onChange={(e) => setField('deviceId', e.target.value)}
              placeholder="BYL|SYS|01"
            />
            <Input
              label="Employee Code"
              value={formData.employeeCode}
              onChange={(e) => setField('employeeCode', e.target.value)}
              placeholder="Employee code"
            />
            <Input
              label="Employee Name"
              value={formData.employeeName}
              onChange={(e) => setField('employeeName', e.target.value)}
              placeholder="Employee name"
            />
            <Input
              label="Role"
              value={formData.role}
              onChange={(e) => setField('role', e.target.value)}
              placeholder="Department or role"
            />
            <Input
              label="Device"
              value={formData.device}
              onChange={(e) => setField('device', e.target.value)}
              placeholder={cpuDerived.device || 'DESKTOP, LAPTOP…'}
            />
          </div>
        </EditSection>

        <EditSection
          title="Peripherals"
          description="Monitor, keyboard, and mouse. Make and serial are taken from the inventory item."
        >
          {loadingLists ? (
            <div className="flex justify-center py-6">
              <Spinner />
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3">
              {peripheralSlots.map((slot) => renderSlotPicker(slot))}
            </div>
          )}
        </EditSection>

        <EditSection
          title="Mobile"
          description="Mobile make and serial come from the selected inventory item."
          accent
        >
          {loadingLists ? (
            <div className="flex justify-center py-4">
              <Spinner />
            </div>
          ) : (
            renderSlotPicker(mobileSlot)
          )}
        </EditSection>

        <EditSection
          title="CPU & specifications"
          description="CPU box, serial, processor, GPU, RAM, and storage come from the selected system."
        >
          {loadingLists ? (
            <div className="flex justify-center py-4">
              <Spinner />
            </div>
          ) : (
            renderSlotPicker(cpuSlot, [
              { label: 'CPU', value: cpuDerived.processor },
              { label: 'GPU', value: cpuDerived.gpu },
              { label: 'RAM', value: cpuDerived.ram },
              { label: 'HDD', value: cpuDerived.hdd },
            ])
          )}
        </EditSection>

        <EditSection
          title="Details on this allocation"
          description={`${filledDetailCount} of ${detailFields.length} details filled. These are the columns on the allocation row.`}
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {detailFields.map((field) => (
              <DetailField key={field.label} label={field.label} value={cleanDetail(field.value)} />
            ))}
          </div>
        </EditSection>

        <EditSection title="Purpose">
          <Textarea
            label="Purpose / notes"
            value={formData.purpose}
            onChange={(e) => setField('purpose', e.target.value)}
            rows={3}
            placeholder="Why is this being allocated?"
          />
        </EditSection>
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
    <Modal
      isOpen
      onClose={onClose}
      title={`Allocation details · ${row.employeeName}`}
      size="full"
      footer={
        <div className="ml-auto">
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </div>
      }
    >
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

        <EditSection title="Employee / Workstation">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <DetailField label="Device ID" value={row.deviceId} />
            <DetailField label="Employee Code" value={row.employeeCode} />
            <DetailField label="Employee Name" value={row.employeeName} />
            <DetailField label="Role" value={row.role} />
            <DetailField label="Device" value={row.device} />
          </div>
        </EditSection>

        <EditSection title="Peripherals">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <DetailField label="Monitor make" value={row.monitorMake} />
            <DetailField label="Monitor Serial No" value={row.monitorSerial} />
            <DetailField label="Keyboard make" value={row.keyboardMake} />
            <DetailField label="KB Serial No" value={row.keyboardSerial} />
            <DetailField label="Mouse make" value={row.mouseMake} />
            <DetailField label="Mouse Serial No" value={row.mouseSerial} />
          </div>
        </EditSection>

        <EditSection title="Mobile" accent>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <DetailField label="Mobile make" value={row.mobileMake} />
            <DetailField label="Mobile Serial No" value={row.mobileSerial} />
          </div>
        </EditSection>

        <EditSection title="CPU & specifications">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <DetailField label="CPU Box" value={row.cpuBox} />
            <DetailField label="CPU Serial No" value={row.cpuSerial} />
            <DetailField label="Processor" value={row.processor} />
            <DetailField label="GPU" value={row.gpu} />
            <DetailField label="RAM" value={row.ram} />
            <DetailField label="HDD" value={row.hdd} />
          </div>
        </EditSection>

        <EditSection title="Linked assets">
          <div className="overflow-x-auto rounded-lg border border-surface-border">
            <table className="min-w-full divide-y divide-surface-border text-sm">
              <thead className="bg-surface-muted">
                <tr>
                  <th className="px-3 py-2.5 text-left text-xs font-medium uppercase tracking-wide text-charcoal-500">
                    Component
                  </th>
                  <th className="px-3 py-2.5 text-left text-xs font-medium uppercase tracking-wide text-charcoal-500">
                    Name
                  </th>
                  <th className="px-3 py-2.5 text-left text-xs font-medium uppercase tracking-wide text-charcoal-500">
                    Device code
                  </th>
                  <th className="px-3 py-2.5 text-left text-xs font-medium uppercase tracking-wide text-charcoal-500">
                    Serial
                  </th>
                  <th className="px-3 py-2.5 text-left text-xs font-medium uppercase tracking-wide text-charcoal-500">
                    Brand
                  </th>
                  <th className="px-3 py-2.5 text-left text-xs font-medium uppercase tracking-wide text-charcoal-500">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-border">
                {row.allocations.map((allocation) => (
                  <tr key={allocation._id}>
                    <td className="whitespace-nowrap px-3 py-2.5 font-medium text-charcoal-800">
                      {formatLinkedComponentLabel(allocation)}
                    </td>
                    <td className="px-3 py-2.5">
                      {allocation.itemName || allocation.item?.name || '—'}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs">
                      {allocation.item?.bylineDeviceId ||
                        allocation.itemCode ||
                        '—'}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs">
                      {allocation.item?.serialNumber || '—'}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5">
                      {allocation.item?.brand || '—'}
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge variant={getStatusColor(allocation.status)} size="sm">
                        {allocation.status}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </EditSection>
      </div>
    </Modal>
  );
}

function EditSection({ title, description, children, accent = false }) {
  return (
    <section
      className={`rounded-xl border-2 p-4 sm:p-5 ${
        accent
          ? 'border-charcoal-300 bg-charcoal-50'
          : 'border-charcoal-200 bg-white'
      }`}
    >
      <div className="mb-4 border-b border-charcoal-200 pb-3">
        <h4 className="text-sm font-bold uppercase tracking-wide text-charcoal-900">
          {title}
        </h4>
        {description && (
          <p className="mt-1 text-sm text-charcoal-600">{description}</p>
        )}
      </div>
      {children}
    </section>
  );
}

function DerivedMeta({ items = [] }) {
  const visible = items.filter((item) => item?.value);
  if (!visible.length) {
    return (
      <p className="text-sm text-charcoal-500">No inventory item selected.</p>
    );
  }
  return (
    <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
      {visible.map((item) => (
        <div
          key={item.label}
          className="rounded-lg border border-charcoal-200 bg-charcoal-50 px-3 py-2"
        >
          <dt className="text-[11px] font-semibold uppercase tracking-wide text-charcoal-600">
            {item.label}
          </dt>
          <dd className="mt-0.5 break-all text-sm font-medium text-charcoal-900">
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

const COMPONENT_KIND_LABELS = {
  monitor: 'Monitor',
  keyboard: 'Keyboard',
  mouse: 'Mouse',
  mobile: 'Mobile',
  cpu: 'CPU',
  ups: 'UPS',
  other: 'Other',
};

const EDIT_INVENTORY_SLOTS = [
  {
    kind: 'monitor',
    section: 'peripherals',
    makeKey: 'monitorMake',
    serialKey: 'monitorSerial',
    makeLabel: 'Monitor make',
    serialLabel: 'Monitor Serial No',
  },
  {
    kind: 'keyboard',
    section: 'peripherals',
    makeKey: 'keyboardMake',
    serialKey: 'keyboardSerial',
    makeLabel: 'Keyboard make',
    serialLabel: 'KB Serial No',
  },
  {
    kind: 'mouse',
    section: 'peripherals',
    makeKey: 'mouseMake',
    serialKey: 'mouseSerial',
    makeLabel: 'Mouse make',
    serialLabel: 'Mouse Serial No',
  },
  {
    kind: 'mobile',
    section: 'mobile',
    makeKey: 'mobileMake',
    serialKey: 'mobileSerial',
    makeLabel: 'Mobile make',
    serialLabel: 'Mobile Serial No',
  },
  {
    kind: 'cpu',
    section: 'cpu',
    makeKey: 'cpuBox',
    serialKey: 'cpuSerial',
    makeLabel: 'CPU Box',
    serialLabel: 'CPU Serial No',
  },
];

const isInventoryAvailable = (item) => {
  const status = String(item?.assetStatus || item?.status || '').toLowerCase();
  return !status || status === 'available' || status === 'in-stock' || status === 'in stock';
};

const inferInventoryItemKind = (item) => {
  const text = `${item?.deviceType || ''} ${item?.category || ''} ${item?.name || ''}`.toLowerCase();
  if (text.includes('monitor')) return 'monitor';
  if (text.includes('keyboard')) return 'keyboard';
  if (text.includes('mouse')) return 'mouse';
  if (
    text.includes('mobile') ||
    text.includes('phone') ||
    text.includes('smartphone') ||
    text.includes('iphone') ||
    text.includes('android')
  ) {
    return 'mobile';
  }
  if (
    text.includes('cpu') ||
    text.includes('cabinet') ||
    text.includes('desktop') ||
    text.includes('laptop') ||
    text.includes('all in one')
  ) {
    return 'cpu';
  }
  if (text.includes('ups')) return 'ups';
  return 'other';
};

const inventoryItemId = (allocation) => {
  if (!allocation) return '';
  return String(allocation.item?._id || allocation.item || '');
};

const formatInventoryOptionLabel = (item) => {
  const code =
    item.bylineDeviceId || item.itemCode || item.serialNumber || item.deviceType || 'Item';
  const brand = item.brand ? ` · ${item.brand}` : '';
  const serial = item.serialNumber ? ` · SN ${item.serialNumber}` : '';
  return `${code} — ${item.name || item.deviceType || 'Inventory'}${brand}${serial}`;
};

const derivedFieldsFromInventoryItem = (item, kind) => {
  if (!item) {
    return {
      make: '',
      serial: '',
      deviceId: '',
      device: '',
      processor: '',
      gpu: '',
      ram: '',
      hdd: '',
    };
  }

  const specs = item.specifications || {};
  const base = {
    make: item.brand || item.name || '',
    serial: item.serialNumber || '',
    deviceId: item.bylineDeviceId || item.deviceId || item.itemCode || '',
    device: item.deviceType || '',
    processor: specs.processor || '',
    gpu: specs.gpu || specs['Graphic Card'] || '',
    ram: specs.ram || '',
    hdd: specs.storage || specs.hdd || '',
  };

  if (kind === 'mobile') {
    return {
      ...base,
      make: item.brand || item.name || '',
      serial: item.serialNumber || item.bylineDeviceId || item.itemCode || '',
    };
  }

  if (kind === 'cpu') {
    return {
      ...base,
      make: item.brand || item.name || '',
    };
  }

  return base;
};

const activeAllocationsByKind = (allocations = []) => {
  const map = {};
  for (const allocation of allocations) {
    if (!ACTIVE_ROW_STATUSES.has(allocation.status)) continue;
    const kind = inferComponentKind(allocation);
    if (!map[kind]) map[kind] = allocation;
  }
  return map;
};

function formatLinkedComponentLabel(allocation) {
  const kind = inferComponentKind(allocation);
  return (
    COMPONENT_KIND_LABELS[kind] ||
    allocation.componentKind ||
    allocation.item?.deviceType ||
    allocation.itemName ||
    allocation.itemType ||
    'Asset'
  );
}

function InventorySlotPicker({
  label,
  kind,
  selectedItemId,
  onSelect,
  inventoryItems,
  currentItem,
  selectedItem,
  search,
  onSearchChange,
  isReplacing,
  details = [],
}) {
  const options = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = (inventoryItems || []).filter((item) => {
      if (inferInventoryItemKind(item) !== kind) return false;
      const isCurrent = currentItem && String(item._id) === String(currentItem._id);
      if (!isCurrent && !isInventoryAvailable(item)) return false;
      if (!q) return true;
      return [
        item.name,
        item.itemCode,
        item.bylineDeviceId,
        item.serialNumber,
        item.brand,
        item.deviceType,
        item.category,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(q));
    });

    if (
      currentItem &&
      !list.some((item) => String(item._id) === String(currentItem._id)) &&
      inferInventoryItemKind(currentItem) === kind
    ) {
      list.unshift(currentItem);
    }

    return list.map((item) => ({
      value: String(item._id),
      label: formatInventoryOptionLabel(item),
    }));
  }, [inventoryItems, kind, search, currentItem]);

  const derived = selectedItem
    ? derivedFieldsFromInventoryItem(selectedItem, kind)
    : { make: '', serial: '', deviceId: '' };

  return (
    <div
      className={`rounded-xl border-2 p-3.5 ${
        isReplacing
          ? 'border-warning-500 bg-warning-50'
          : 'border-charcoal-300 bg-white'
      }`}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h5 className="text-sm font-bold text-charcoal-900">{label}</h5>
        {isReplacing ? (
          <Badge variant="warning" size="sm">
            will replace current
          </Badge>
        ) : selectedItemId ? (
          <Badge variant="success" size="sm">
            from inventory
          </Badge>
        ) : (
          <Badge variant="gray" size="sm">
            not assigned
          </Badge>
        )}
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,0.9fr)_minmax(0,1.4fr)]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal-500" />
          <input
            type="search"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Filter inventory…"
            aria-label={`Filter ${label} inventory`}
            className="input border-charcoal-300 pl-9 font-medium text-charcoal-900 placeholder:text-charcoal-400"
          />
        </div>
        <select
          value={selectedItemId}
          onChange={(e) => onSelect(e.target.value)}
          aria-label={`Select ${label} from IT inventory`}
          className="input border-charcoal-300 font-medium text-charcoal-900"
        >
          <option value="">
            {options.length
              ? `Select ${label.toLowerCase()}…`
              : `No available ${label.toLowerCase()}`}
          </option>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
          {selectedItemId &&
            !options.some((option) => option.value === selectedItemId) && (
              <option value={selectedItemId}>Current selection</option>
            )}
        </select>
      </div>

      {(derived.make || derived.serial || details.some((item) => item?.value)) && (
        <div className="mt-3 flex flex-wrap gap-2 border-t border-charcoal-200 pt-3">
          {derived.make && (
            <span className="inline-flex max-w-full items-center rounded-md border border-charcoal-300 bg-charcoal-100 px-2.5 py-1 text-xs font-semibold text-charcoal-900">
              {derived.make}
            </span>
          )}
          {derived.serial && (
            <span className="inline-flex max-w-full items-center rounded-md border border-charcoal-300 bg-charcoal-100 px-2.5 py-1 font-mono text-xs font-semibold text-charcoal-900">
              SN {derived.serial}
            </span>
          )}
          {derived.deviceId && kind === 'cpu' && (
            <span className="inline-flex max-w-full items-center rounded-md border border-charcoal-300 bg-charcoal-100 px-2.5 py-1 font-mono text-xs font-semibold text-charcoal-900">
              {derived.deviceId}
            </span>
          )}
          {details
            .filter((item) => item?.value)
            .map((item) => (
              <span
                key={item.label}
                className="inline-flex max-w-full items-center rounded-md border border-charcoal-300 bg-charcoal-100 px-2.5 py-1 text-xs font-semibold text-charcoal-900"
                title={`${item.label}: ${item.value}`}
              >
                <span className="mr-1 text-charcoal-600">{item.label}:</span>
                {item.value}
              </span>
            ))}
        </div>
      )}
    </div>
  );
}

function EditAllocationRowModal({ row, onClose, onSuccess, onDelete, getStatusColor }) {
  const currentUserId =
    row.primary?.allocatedTo?._id || row.primary?.allocatedTo || '';
  const activeByKind = useMemo(
    () => activeAllocationsByKind(row.allocations),
    [row.allocations]
  );

  const initialSlotSelections = useMemo(() => {
    const next = {};
    for (const slot of EDIT_INVENTORY_SLOTS) {
      next[slot.kind] = inventoryItemId(activeByKind[slot.kind]) || '';
    }
    return next;
  }, [activeByKind]);

  const [users, setUsers] = useState([]);
  const [inventoryItems, setInventoryItems] = useState([]);
  const [userSearch, setUserSearch] = useState('');
  const [slotSearches, setSlotSearches] = useState({
    cpu: '',
    monitor: '',
    keyboard: '',
    mouse: '',
    mobile: '',
  });
  const [slotSelections, setSlotSelections] = useState(initialSlotSelections);
  const [loadingLists, setLoadingLists] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [formData, setFormData] = useState({
    status: row.status === 'replaced' ? 'active' : row.status || 'active',
    allocatedTo: currentUserId,
    purpose: row.primary?.purpose || 'Imported allocation',
    // Same workstation fields as Allocation details (row sourceDetails), not CPU inventory codes.
    deviceId: row.deviceId === '—' ? '' : row.deviceId || '',
    device: row.device === '—' ? '' : row.device || '',
    employeeCode: row.employeeCode === '—' ? '' : row.employeeCode || '',
    employeeName: row.employeeName === 'Unknown' ? '' : row.employeeName || '',
    role: row.role === '—' ? '' : row.role || '',
  });

  useEffect(() => {
    setSlotSelections(initialSlotSelections);
  }, [initialSlotSelections]);

  useEffect(() => {
    const load = async () => {
      setLoadingLists(true);
      try {
        const [allUsers, allInventory] = await Promise.all([
          fetchAllPages(
            usersAPI.getAll,
            { sortBy: 'name', sortOrder: 'asc' },
            { itemsKey: 'users' }
          ),
          fetchAllPages(
            inventoryAPI.getAll,
            { sortBy: 'name', sortOrder: 'asc' },
            { itemsKey: 'items' }
          ),
        ]);
        setUsers((allUsers || []).filter((user) => user.isActive !== false));
        setInventoryItems(allInventory || []);
      } catch (err) {
        console.error(err);
        setError(apiError(err, 'Failed to load employees and IT inventory'));
      } finally {
        setLoadingLists(false);
      }
    };
    load();
  }, []);

  const setField = (key, value) => setFormData((prev) => ({ ...prev, [key]: value }));

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter((user) =>
      [user.name, user.fullName, user.referenceCode, user.employeeId, user.email, user.department]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(q))
    );
  }, [users, userSearch]);

  const resolveSelectedItem = useCallback(
    (kind) => {
      const selectedId = slotSelections[kind];
      if (!selectedId) return null;
      const fromInventory = inventoryItems.find(
        (item) => String(item._id) === String(selectedId)
      );
      if (fromInventory) return fromInventory;
      const current = activeByKind[kind]?.item;
      if (current && String(current._id || current) === String(selectedId)) {
        return typeof current === 'object' ? current : null;
      }
      return null;
    },
    [slotSelections, inventoryItems, activeByKind]
  );

  const derivedByKind = useMemo(() => {
    const next = {};
    for (const slot of EDIT_INVENTORY_SLOTS) {
      next[slot.kind] = derivedFieldsFromInventoryItem(
        resolveSelectedItem(slot.kind),
        slot.kind
      );
    }
    return next;
  }, [resolveSelectedItem]);

  const linkedAssets = useMemo(() => {
    const order = ['cpu', 'monitor', 'keyboard', 'mouse', 'mobile', 'ups', 'other'];
    const existing = [...(row.allocations || [])].map((allocation) => {
      const kind = inferComponentKind(allocation);
      const selectedId = slotSelections[kind];
      const currentId = inventoryItemId(allocation);
      const isActiveSlot = ACTIVE_ROW_STATUSES.has(allocation.status);
      if (
        isActiveSlot &&
        selectedId &&
        currentId &&
        String(selectedId) !== String(currentId) &&
        EDIT_INVENTORY_SLOTS.some((slot) => slot.kind === kind)
      ) {
        return { ...allocation, status: 'replaced', __pendingReplace: true };
      }
      return allocation;
    });

    const pendingAdds = [];
    for (const slot of EDIT_INVENTORY_SLOTS) {
      const selectedId = slotSelections[slot.kind];
      const current = activeByKind[slot.kind];
      if (!selectedId) continue;
      if (current && String(inventoryItemId(current)) === String(selectedId)) continue;
      if (current) {
        const item = resolveSelectedItem(slot.kind);
        if (!item) continue;
        pendingAdds.push({
          _id: `pending-${slot.kind}`,
          status: 'active',
          componentKind: slot.kind,
          itemName: item.name,
          itemCode: item.bylineDeviceId || item.itemCode || item.serialNumber,
          item,
          __pendingAdd: true,
        });
      } else {
        const item = resolveSelectedItem(slot.kind);
        if (!item) continue;
        pendingAdds.push({
          _id: `pending-${slot.kind}`,
          status: 'active',
          componentKind: slot.kind,
          itemName: item.name,
          itemCode: item.bylineDeviceId || item.itemCode || item.serialNumber,
          item,
          __pendingAdd: true,
        });
      }
    }

    return [...existing, ...pendingAdds].sort(
      (a, b) =>
        order.indexOf(inferComponentKind(a)) - order.indexOf(inferComponentKind(b)) ||
        String(a.itemName || '').localeCompare(String(b.itemName || ''))
    );
  }, [row.allocations, slotSelections, activeByKind, resolveSelectedItem]);

  const handleAssigneeChange = (userId) => {
    const selected = users.find((user) => user._id === userId);
    setFormData((prev) => ({
      ...prev,
      allocatedTo: userId,
      employeeName: selected?.name || prev.employeeName,
      employeeCode:
        selected?.referenceCode || selected?.employeeId || prev.employeeCode,
      role: selected?.department || prev.role,
    }));
  };

  const handleSlotSelect = (kind, itemId) => {
    setSlotSelections((prev) => ({ ...prev, [kind]: itemId }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      if (!formData.allocatedTo) {
        throw new Error('Select an employee to assign this allocation to');
      }

      const cpuDerived = derivedByKind.cpu || {};
      const sourceDetails = {
        'Employee Code': formData.employeeCode,
        'Employee Name': formData.employeeName,
        Role: formData.role,
        // Keep kit-level workstation identity (matches Allocation details), not CPU item codes.
        'Device ID': formData.deviceId,
        Device: formData.device,
        'Monitor make': derivedByKind.monitor?.make,
        'Monitor Serial No': derivedByKind.monitor?.serial,
        'Keyboard make': derivedByKind.keyboard?.make,
        'KB Serial No': derivedByKind.keyboard?.serial,
        'Mouse make': derivedByKind.mouse?.make,
        'Mouse Serial No': derivedByKind.mouse?.serial,
        'Mobile make': derivedByKind.mobile?.make,
        'Mobile Serial No': derivedByKind.mobile?.serial,
        'CPU Box': cpuDerived.make,
        'CPU Serial No': cpuDerived.serial,
        Processor: cpuDerived.processor,
        GPU: cpuDerived.gpu,
        RAM: cpuDerived.ram,
        HDD: cpuDerived.hdd,
      };

      const activeIds = (row.allocations || [])
        .filter((allocation) => ACTIVE_ROW_STATUSES.has(allocation.status))
        .map((allocation) => allocation._id);
      const replacedAllocationIds = new Set();

      // Replace / add inventory components first so status updates don't block replace.
      for (const slot of EDIT_INVENTORY_SLOTS) {
        const selectedId = slotSelections[slot.kind];
        const current = activeByKind[slot.kind];
        const currentId = inventoryItemId(current);

        if (selectedId && currentId && String(selectedId) === String(currentId)) {
          continue;
        }

        if (selectedId && currentId && String(selectedId) !== String(currentId)) {
          await allocationsAPI.replaceItem(current._id, {
            item: selectedId,
            componentKind: slot.kind,
            reason: `Replaced ${COMPONENT_KIND_LABELS[slot.kind] || slot.kind} from edit allocation`,
            purpose: formData.purpose,
          });
          replacedAllocationIds.add(String(current._id));
          continue;
        }

        if (selectedId && !currentId) {
          const item = resolveSelectedItem(slot.kind);
          await allocationsAPI.create({
            itemType: 'inventory',
            item: selectedId,
            itemModel: 'InventoryItem',
            itemName: item?.name,
            itemCode:
              item?.bylineDeviceId || item?.itemCode || item?.serialNumber,
            allocatedTo: formData.allocatedTo,
            componentKind: slot.kind,
            purpose: formData.purpose || 'Imported allocation',
            status: 'active',
            sourceDetails: {
              ...(formData.deviceId ? { 'Device ID': formData.deviceId } : {}),
              ...(formData.device ? { Device: formData.device } : {}),
            },
          });
        }
      }

      const idsToUpdate = activeIds.filter(
        (id) => !replacedAllocationIds.has(String(id))
      );

      const updates = {
        purpose: formData.purpose,
        sourceDetails: Object.fromEntries(
          Object.entries(sourceDetails).filter(([, value]) => String(value || '').trim())
        ),
      };

      if (['active', 'returned', 'overdue', 'cancelled'].includes(formData.status)) {
        updates.status = formData.status;
      }

      if (String(formData.allocatedTo) !== String(currentUserId)) {
        updates.allocatedTo = formData.allocatedTo;
      }

      if (idsToUpdate.length) {
        await allocationsAPI.bulkUpdate(idsToUpdate, updates);
      }

      onSuccess();
    } catch (err) {
      setError(apiError(err, err.message || 'Failed to update allocation row'));
    } finally {
      setLoading(false);
    }
  };

  const peripheralSlots = EDIT_INVENTORY_SLOTS.filter((slot) => slot.section === 'peripherals');
  const mobileSlot = EDIT_INVENTORY_SLOTS.find((slot) => slot.section === 'mobile');
  const cpuSlot = EDIT_INVENTORY_SLOTS.find((slot) => slot.section === 'cpu');
  const cpuDerived = derivedByKind.cpu || {};

  const isSlotReplacing = (kind) => {
    const selectedId = slotSelections[kind];
    const currentId = inventoryItemId(activeByKind[kind]);
    return Boolean(selectedId && currentId && String(selectedId) !== String(currentId));
  };

  const renderSlotPicker = (slot, extraDetails = []) => (
    <InventorySlotPicker
      key={slot.kind}
      label={COMPONENT_KIND_LABELS[slot.kind]}
      kind={slot.kind}
      selectedItemId={slotSelections[slot.kind] || ''}
      onSelect={(value) => handleSlotSelect(slot.kind, value)}
      inventoryItems={inventoryItems}
      currentItem={activeByKind[slot.kind]?.item}
      selectedItem={resolveSelectedItem(slot.kind)}
      search={slotSearches[slot.kind] || ''}
      onSearchChange={(value) =>
        setSlotSearches((prev) => ({ ...prev, [slot.kind]: value }))
      }
      isReplacing={isSlotReplacing(slot.kind)}
      details={extraDetails}
    />
  );

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={`Edit allocation · ${row.employeeName}`}
      size="full"
      footer={
        <>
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
            <Button type="button" variant="outline" onClick={onClose} disabled={loading}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="edit-allocation-row-form"
              variant="primary"
              loading={loading}
              disabled={loadingLists}
            >
              Save Changes
            </Button>
          </div>
        </>
      }
    >
      <form id="edit-allocation-row-form" onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <div className="rounded-lg border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-700">
            {error}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-charcoal-200 bg-charcoal-50 px-3 py-2 text-sm text-charcoal-800">
          <Badge variant={getStatusColor?.(row.status) || 'gray'}>{row.status}</Badge>
          <span className="font-medium">
            {row.componentCount} linked asset{row.componentCount === 1 ? '' : 's'}
          </span>
          <span className="text-charcoal-400">·</span>
          <span>
            One inventory picker per component. Changing an item marks the previous one as
            replaced.
          </span>
        </div>

        <EditSection
          title="Assignment"
          description="Status and employee for this allocation row."
        >
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Select
              label="Status"
              value={formData.status}
              onChange={(e) => setField('status', e.target.value)}
              className="border-charcoal-300 font-medium"
              options={[
                { value: 'active', label: 'Active' },
                { value: 'returned', label: 'Returned' },
                { value: 'overdue', label: 'Overdue' },
                { value: 'cancelled', label: 'Cancelled' },
              ]}
            />
            <Input
              label="Search employees"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Filter by name, employee code, email…"
              className="border-charcoal-300 font-medium"
            />
            <Select
              label="Assign To"
              value={formData.allocatedTo}
              onChange={(e) => handleAssigneeChange(e.target.value)}
              required
              disabled={loadingLists}
              className="border-charcoal-300 font-medium"
              placeholder={loadingLists ? 'Loading employees…' : 'Select employee'}
              options={[
                ...filteredUsers.map((user) => ({
                  value: user._id,
                  label: `${user.name || user.fullName || 'User'} (${user.referenceCode || user.employeeId || user.email || 'no code'})`,
                })),
                ...(formData.allocatedTo &&
                !filteredUsers.some((user) => user._id === formData.allocatedTo)
                  ? users
                      .filter((user) => user._id === formData.allocatedTo)
                      .map((user) => ({
                        value: user._id,
                        label: `${user.name || user.fullName || 'User'} (${user.referenceCode || user.employeeId || user.email || 'no code'})`,
                      }))
                  : []),
              ]}
            />
          </div>
        </EditSection>

        <EditSection
          title="Employee / Workstation"
          description="Same workstation identity as Allocation details (not the CPU inventory code)."
        >
          <DerivedMeta
            items={[
              { label: 'Device ID', value: formData.deviceId },
              { label: 'Employee Code', value: formData.employeeCode },
              { label: 'Employee Name', value: formData.employeeName },
              { label: 'Role', value: formData.role },
              { label: 'Device', value: formData.device },
            ]}
          />
        </EditSection>

        <EditSection
          title="Peripherals"
          description="One inventory selection each for monitor, keyboard, and mouse."
        >
          {loadingLists ? (
            <div className="flex justify-center py-6">
              <Spinner />
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3">
              {peripheralSlots.map((slot) => renderSlotPicker(slot))}
            </div>
          )}
        </EditSection>

        <EditSection
          title="Mobile"
          description="Select a mobile from available IT inventory."
          accent
        >
          {loadingLists ? (
            <div className="flex justify-center py-4">
              <Spinner />
            </div>
          ) : (
            renderSlotPicker(mobileSlot)
          )}
        </EditSection>

        <EditSection
          title="CPU & specifications"
          description="Select a CPU / system from IT inventory. Specs come from that item."
        >
          {loadingLists ? (
            <div className="flex justify-center py-4">
              <Spinner />
            </div>
          ) : (
            <div className="space-y-3">
              {renderSlotPicker(cpuSlot, [
                { label: 'CPU', value: cpuDerived.processor },
                { label: 'GPU', value: cpuDerived.gpu },
                { label: 'RAM', value: cpuDerived.ram },
                { label: 'HDD', value: cpuDerived.hdd },
              ])}
            </div>
          )}
        </EditSection>

        <EditSection
          title="Linked assets"
          description="Every inventory item on this employee row. Replaced components stay listed with status replaced."
        >
          <div className="overflow-x-auto rounded-lg border-2 border-charcoal-200">
            <table className="min-w-full divide-y divide-charcoal-200 text-sm">
              <thead className="bg-charcoal-100">
                <tr>
                  <th className="px-3 py-2.5 text-left text-xs font-bold uppercase tracking-wide text-charcoal-700">
                    Component
                  </th>
                  <th className="px-3 py-2.5 text-left text-xs font-bold uppercase tracking-wide text-charcoal-700">
                    Name
                  </th>
                  <th className="px-3 py-2.5 text-left text-xs font-bold uppercase tracking-wide text-charcoal-700">
                    Device code
                  </th>
                  <th className="px-3 py-2.5 text-left text-xs font-bold uppercase tracking-wide text-charcoal-700">
                    Serial
                  </th>
                  <th className="px-3 py-2.5 text-left text-xs font-bold uppercase tracking-wide text-charcoal-700">
                    Brand
                  </th>
                  <th className="px-3 py-2.5 text-left text-xs font-bold uppercase tracking-wide text-charcoal-700">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-charcoal-200 bg-white">
                {linkedAssets.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-3 py-6 text-center text-sm text-charcoal-600"
                    >
                      No linked assets on this row.
                    </td>
                  </tr>
                ) : (
                  linkedAssets.map((allocation) => (
                    <tr
                      key={allocation._id}
                      className={
                        allocation.status === 'replaced'
                          ? 'bg-warning-50 hover:bg-warning-100/70'
                          : 'hover:bg-charcoal-50'
                      }
                    >
                      <td className="whitespace-nowrap px-3 py-2.5 font-semibold text-charcoal-900">
                        {formatLinkedComponentLabel(allocation)}
                      </td>
                      <td className="px-3 py-2.5 text-charcoal-800">
                        {allocation.itemName || allocation.item?.name || '—'}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs font-medium text-charcoal-800">
                        {allocation.item?.bylineDeviceId ||
                          allocation.item?.deviceId ||
                          allocation.itemCode ||
                          '—'}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs font-medium text-charcoal-800">
                        {allocation.item?.serialNumber || '—'}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 font-medium text-charcoal-800">
                        {allocation.item?.brand || '—'}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        <Badge
                          variant={getStatusColor?.(allocation.status) || 'gray'}
                          size="sm"
                        >
                          {allocation.status}
                        </Badge>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </EditSection>

        <EditSection title="Purpose">
          <Textarea
            label="Purpose / notes"
            value={formData.purpose}
            onChange={(e) => setField('purpose', e.target.value)}
            rows={3}
            placeholder="Why this kit is allocated…"
          />
        </EditSection>
      </form>
    </Modal>
  );
}
