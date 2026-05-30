import React, { useCallback, useEffect, useMemo, useState } from 'react';
import api from '@/services/api';
import '../styles/SystemsPage.css';
import Modal from '@/components/ui/Modal';
import SystemFormFields, { fieldClass, HARDWARE_CHANGE_PLACEHOLDERS } from '@/components/systems/SystemFormFields';
import QrCodeCard from '@/components/systems/QrCodeCard';
import UnifiedSystemDetailsModal from '@/components/systems/UnifiedSystemDetailsModal';
import AllocationHistoryManagerModal from '@/components/systems/AllocationHistoryManagerModal';
import {
  Search, Plus, Download, RefreshCw, QrCode,
  ChevronDown, ChevronUp, SlidersHorizontal,
} from 'lucide-react';
import Spinner from '@/components/ui/Spinner';
import Banner from '@/components/ui/Banner';
import Toast from '@/components/ui/Toast';

const STATUS_OPTIONS = ['Available', 'Assigned', 'Repair', 'Damaged', 'Retired', 'Scrapped'];
const ASSET_TYPES = ['Desktop', 'Laptop', 'Workstation'];
const WARRANTY_FILTERS = [
  { value: '', label: 'All warranty' },
  { value: 'active', label: 'Active' },
  { value: 'expiring_soon', label: 'Expiring soon' },
  { value: 'expired', label: 'Expired' },
  { value: 'unknown', label: 'Unknown' },
];

const EMPTY_FILTERS = {
  search: '',
  status: '',
  department: '',
  assetType: '',
  warrantyState: '',
  assignedTo: '',
};

const EMPTY_FORM = {
  assetType: 'Workstation',
  status: 'Available',
  inventoryItem: '',
  primarySerialNumber: '',
  department: '',
  location: '',
  seatNo: '',
  assignedTo: '',
  processor: '',
  ram: '',
  storage: '',
  gpu: '',
  cpuBox: '',
  remark: '',
};

const EMPTY_HW_FORM = {
  component: '',
  previousValue: '',
  newValue: '',
  reason: '',
  specField: '',
};

const STATUS_CHIP_CLASS = {
  Available: 'system-card__chip--available',
  Assigned: 'system-card__chip--assigned',
  Repair: 'system-card__chip--repair',
  Damaged: 'system-card__chip--damaged',
  Retired: 'system-card__chip--retired',
  Scrapped: 'system-card__chip--scrapped',
};

const WARRANTY_CHIP_CLASS = {
  success: 'system-card__chip--warranty-active',
  primary: 'system-card__chip--warranty-active',
  warning: 'system-card__chip--warranty-warning',
  error: 'system-card__chip--warranty-expired',
  default: 'system-card__chip--warranty-unknown',
};

const ALL_SYSTEMS_LIMIT = 2000;

function warrantyLabel(state) {
  const map = {
    active: { label: 'Warranty active', color: 'success' },
    expiring_soon: { label: 'Expiring soon', color: 'warning' },
    expired: { label: 'Expired', color: 'error' },
    unknown: { label: 'No warranty data', color: 'default' },
  };
  return map[state] || map.unknown;
}

function getWarrantyState(system) {
  if (!system?.warrantyExpiry) return 'unknown';
  const expiry = new Date(system.warrantyExpiry);
  if (expiry < new Date()) return 'expired';
  if ((expiry - new Date()) / 86400000 <= 90) return 'expiring_soon';
  return 'active';
}

function countActiveFilters(filters) {
  return Object.entries(filters).filter(([, v]) => Boolean(v)).length;
}

/** Card subtitle: CPU/workstation serials are labeled "System", not asset type "Desktop". */
function systemCardMetaLabel(assetType) {
  if (assetType === 'Laptop') return 'Laptop';
  return 'System';
}

function formFromSystem(s) {
  if (!s) return { ...EMPTY_FORM };
  return {
    assetType: s.assetType || 'Workstation',
    status: s.status || 'Available',
    inventoryItem: s.inventoryItem?._id || s.inventoryItem || '',
    primarySerialNumber: s.primarySerialNumber || '',
    department: s.department || '',
    location: s.location || '',
    seatNo: s.seatNo || '',
    assignedTo: s.assignedTo?._id || '',
    processor: s.specifications?.processor || '',
    ram: s.specifications?.ram || '',
    storage: s.specifications?.storage || '',
    gpu: s.specifications?.gpu || '',
    cpuBox: s.specifications?.cpuBox || '',
    remark: s.remark || '',
  };
}

function buildPayload(form) {
  return {
    assetType: form.assetType,
    status: form.status,
    inventoryItem: form.inventoryItem || null,
    primarySerialNumber: form.primarySerialNumber,
    department: form.department,
    location: form.location,
    seatNo: form.seatNo,
    assignedTo: form.assignedTo || null,
    remark: form.remark,
    specifications: {
      processor: form.processor,
      ram: form.ram,
      storage: form.storage,
      gpu: form.gpu,
      cpuBox: form.cpuBox,
    },
  };
}

function SystemsPage() {
  const [systems, setSystems] = useState([]);
  const [users, setUsers] = useState([]);
  const [inventory, setInventory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [totalCount, setTotalCount] = useState(0);
  const [filters, setFilters] = useState({ ...EMPTY_FILTERS });
  const [filtersExpanded, setFiltersExpanded] = useState(false);
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'info' });
  const [migrating, setMigrating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [viewLoading, setViewLoading] = useState(false);
  const [regenerating, setRegenerating] = useState(false);

  const [migrateModalOpen, setMigrateModalOpen] = useState(false);
  const [syncingAllocations, setSyncingAllocations] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [detailsModalOpen, setDetailsModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [hwModalOpen, setHwModalOpen] = useState(false);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [historyManagerOpen, setHistoryManagerOpen] = useState(false);
  const [regenerateModalOpen, setRegenerateModalOpen] = useState(false);

  const [activeSystem, setActiveSystem] = useState(null);
  const [timeline, setTimeline] = useState([]);
  const [timelineLoading, setTimelineLoading] = useState(false);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [hwForm, setHwForm] = useState({ ...EMPTY_HW_FORM });

  const user = JSON.parse(sessionStorage.getItem('user') || '{}');
  const isAdmin = user.role === 'admin';
  const canSyncAllocations = user.role === 'admin' || user.role === 'technician';
  const activeFilterCount = useMemo(() => countActiveFilters(filters), [filters]);

  const fetchSystems = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page: 1, limit: ALL_SYSTEMS_LIMIT, ...filters };
      Object.keys(params).forEach((k) => {
        if (!params[k]) delete params[k];
      });
      const { data } = await api.get('/systems', { params });
      setSystems(data.systems || []);
      setTotalCount(data.pagination?.total ?? (data.systems || []).length);
    } catch {
      setSnackbar({ open: true, message: 'Failed to load systems.', severity: 'error' });
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    fetchSystems();
  }, [fetchSystems]);

  useEffect(() => {
    api.get('/systems/meta/assignees').then(({ data }) => setUsers(data || [])).catch(() => {});
    api.get('/inventory').then(({ data }) => setInventory(Array.isArray(data) ? data : [])).catch(() => {});
  }, []);

  const loadTimeline = async (systemId) => {
    setTimelineLoading(true);
    try {
      const { data } = await api.get(`/systems/${systemId}/history`);
      setTimeline(data.events || []);
    } catch {
      setTimeline([]);
    } finally {
      setTimelineLoading(false);
    }
  };

  const loadFullSystem = async (systemId) => {
    const { data } = await api.get(`/systems/${systemId}`);
    return data.system;
  };

  const openDetailsModal = (system) => {
    setActiveSystem(system);
    setDetailsModalOpen(true);
    setViewLoading(true);
    setTimeline([]);

    loadFullSystem(system._id)
      .then((full) => {
        setActiveSystem(full);
        return loadTimeline(system._id);
      })
      .catch(() => {
        setSnackbar({ open: true, message: 'Could not load full details. Showing summary.', severity: 'warning' });
      })
      .finally(() => setViewLoading(false));
  };

  const closeDetailsModal = () => {
    setDetailsModalOpen(false);
    setActiveSystem(null);
    setTimeline([]);
  };

  const refreshActiveSystem = async () => {
    if (!activeSystem?._id) return;
    try {
      const full = await loadFullSystem(activeSystem._id);
      setActiveSystem(full);
      await loadTimeline(activeSystem._id);
    } catch {
      setSnackbar({ open: true, message: 'Could not refresh system details.', severity: 'warning' });
    }
  };

  const openCreateModal = () => {
    setForm({ ...EMPTY_FORM });
    setCreateModalOpen(true);
  };

  const openEditModal = (system) => {
    setActiveSystem(system);
    setForm(formFromSystem(system));
    setEditModalOpen(true);
  };

  const openEditFromDetails = () => {
    openEditModal(activeSystem);
  };

  const openHwModal = (system) => {
    setActiveSystem(system);
    setHwForm({ ...EMPTY_HW_FORM });
    setHwModalOpen(true);
  };

  const openHwFromDetails = () => {
    openHwModal(activeSystem);
  };

  const handleExport = async () => {
    setExportModalOpen(false);
    try {
      const response = await api.get('/systems/export', { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'it-systems-export.csv';
      link.click();
      window.URL.revokeObjectURL(url);
      setSnackbar({ open: true, message: 'Export downloaded.', severity: 'success' });
    } catch {
      setSnackbar({ open: true, message: 'Export failed.', severity: 'error' });
    }
  };

  const handleSyncFromAllocations = async () => {
    setSyncingAllocations(true);
    try {
      const { data } = await api.post('/allocations/sync-systems');
      const reconcileNote = data.reconcile?.orphansFixed
        ? ` Fixed ${data.reconcile.orphansFixed} orphan Assigned records.`
        : '';
      const dedupeNote = data.dedupe?.systemsRemoved
        ? ` Removed ${data.dedupe.systemsRemoved} duplicate system(s).`
        : '';
      const namesNote = data.dedupe?.namesFixed?.length
        ? ` Cleaned: ${data.dedupe.namesFixed.join(', ')}.`
        : '';
      setSnackbar({
        open: true,
        message: `${data.message || 'Synced.'}${dedupeNote}${namesNote}${reconcileNote}`,
        severity: 'success',
      });
      fetchSystems();
    } catch (err) {
      setSnackbar({
        open: true,
        message: err.response?.data?.message || 'Sync from allocations failed.',
        severity: 'error',
      });
    } finally {
      setSyncingAllocations(false);
    }
  };

  const handleMigrate = async () => {
    setMigrateModalOpen(false);
    setMigrating(true);
    try {
      const { data } = await api.post('/systems/migrate');
      const inv = data.fromInventory || {};
      const alloc = data.fromAllocations || {};
      setSnackbar({
        open: true,
        message: `Migration done: ${data.totalSystems} total systems. `
          + `Allocations: +${alloc.created || 0}. Inventory CPUs/Laptops: +${inv.created || 0}.`,
        severity: 'success',
      });
      fetchSystems();
    } catch (err) {
      setSnackbar({
        open: true,
        message: err.response?.data?.message || 'Migration failed.',
        severity: 'error',
      });
    } finally {
      setMigrating(false);
    }
  };

  const handleSave = async (isCreate) => {
    setSaving(true);
    try {
      const payload = buildPayload(form);
      if (isCreate) {
        const { data } = await api.post('/systems', payload);
        setCreateModalOpen(false);
        setSnackbar({ open: true, message: 'System created.', severity: 'success' });
        fetchSystems();
        openDetailsModal(data);
      } else {
        await api.put(`/systems/${activeSystem._id}`, payload);
        setEditModalOpen(false);
        setSnackbar({ open: true, message: 'System updated.', severity: 'success' });
        fetchSystems();
        if (detailsModalOpen) {
          await refreshActiveSystem();
        }
      }
    } catch (err) {
      setSnackbar({
        open: true,
        message: err.response?.data?.message || 'Save failed.',
        severity: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleHardwareChange = async () => {
    if (!activeSystem?._id) return;
    setSaving(true);
    try {
      await api.post(`/systems/${activeSystem._id}/hardware-changes`, hwForm);
      setHwModalOpen(false);
      setHwForm({ ...EMPTY_HW_FORM });
      setSnackbar({ open: true, message: 'Hardware change logged.', severity: 'success' });
      fetchSystems();
      if (detailsModalOpen) await refreshActiveSystem();
    } catch (err) {
      setSnackbar({
        open: true,
        message: err.response?.data?.message || 'Could not log change.',
        severity: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleRegenerateQr = async () => {
    if (!activeSystem?._id) return;
    setRegenerateModalOpen(false);
    setRegenerating(true);
    try {
      const { data } = await api.post(`/systems/${activeSystem._id}/qr/regenerate`);
      setActiveSystem(data.system);
      await loadTimeline(activeSystem._id);
      setSnackbar({ open: true, message: 'QR code regenerated.', severity: 'success' });
      fetchSystems();
    } catch {
      setSnackbar({ open: true, message: 'QR regeneration failed.', severity: 'error' });
    } finally {
      setRegenerating(false);
    }
  };

  const clearFilters = () => setFilters({ ...EMPTY_FILTERS });

  const statusChipClass = (status) =>
    STATUS_CHIP_CLASS[status] || 'system-card__chip--retired';

  const activeWarranty = activeSystem ? warrantyLabel(getWarrantyState(activeSystem)) : null;

  const modalFooterBtn = 'systems-btn';
  const modalFooterPrimary = 'systems-btn systems-btn--primary';

  const showScrollHint = !loading && systems.length > 6;

  return (
    <div className="systems-page-container">
      <div className="systems-page">
        <header className="systems-hero systems-hero--compact">
          <div className="systems-hero__text">
            <span className="systems-hero__overline">Asset Tracking</span>
            <h1 className="systems-hero__title">
              <span className="systems-hero__title-accent">Manage</span>
              {' '}
              IT Systems & Assets
            </h1>
            <div className="systems-page__stats">
              <span className="systems-stat-chip systems-stat-chip--accent">
                {totalCount} systems
              </span>
              {activeFilterCount > 0 ? (
                <span className="systems-stat-chip">
                  {activeFilterCount} filter{activeFilterCount !== 1 ? 's' : ''} active
                </span>
              ) : null}
            </div>
          </div>
          <div className="systems-page__actions">
            <button type="button" onClick={() => setExportModalOpen(true)} className="systems-btn">
              <Download className="h-4 w-4" aria-hidden /> Export
            </button>
            {canSyncAllocations ? (
              <button
                type="button"
                onClick={handleSyncFromAllocations}
                disabled={syncingAllocations || migrating}
                className="systems-btn"
                title="Pull equipment and assignee data from Asset Allocations"
              >
                <RefreshCw className={`h-4 w-4 ${syncingAllocations ? 'animate-spin' : ''}`} aria-hidden />
                {syncingAllocations ? 'Syncing…' : 'Sync from allocations'}
              </button>
            ) : null}
            {isAdmin ? (
              <button
                type="button"
                onClick={() => setMigrateModalOpen(true)}
                disabled={migrating || syncingAllocations}
                className="systems-btn"
              >
                <RefreshCw className={`h-4 w-4 ${migrating ? 'animate-spin' : ''}`} aria-hidden />
                {migrating ? 'Migrating…' : 'Migrate'}
              </button>
            ) : null}
            <button type="button" onClick={openCreateModal} className="systems-btn systems-btn--primary">
              <Plus className="h-4 w-4" aria-hidden /> Add System
            </button>
          </div>
        </header>

        <div className={`systems-filters ${filtersExpanded ? 'systems-filters--expanded' : ''}`}>
          <div className="systems-filters__bar">
            <div className="systems-filters__search-wrap">
              <Search className="systems-filters__search-icon" aria-hidden />
              <input
                className="systems-filters__search"
                placeholder="System ID, serial, employee…"
                value={filters.search}
                onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
                onKeyDown={(e) => e.key === 'Enter' && fetchSystems()}
              />
            </div>
            <button
              type="button"
              className="systems-filters__toggle"
              onClick={() => setFiltersExpanded((v) => !v)}
              aria-expanded={filtersExpanded}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden />
              Filters
              {activeFilterCount > 0 ? (
                <span className="systems-filters__badge">{activeFilterCount}</span>
              ) : null}
              {filtersExpanded ? (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden />
              )}
            </button>
            <button type="button" className="systems-filters__apply" onClick={() => fetchSystems()}>
              Apply
            </button>
          </div>
          <div className="systems-filters__panel">
            <select
              className="systems-filters__field"
              value={filters.status}
              onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}
            >
              <option value="">All Status</option>
              {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <select
              className="systems-filters__field"
              value={filters.assetType}
              onChange={(e) => setFilters((f) => ({ ...f, assetType: e.target.value }))}
            >
              <option value="">All Types</option>
              {ASSET_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            <select
              className="systems-filters__field"
              value={filters.warrantyState}
              onChange={(e) => setFilters((f) => ({ ...f, warrantyState: e.target.value }))}
            >
              {WARRANTY_FILTERS.map((w) => <option key={w.value} value={w.value}>{w.label}</option>)}
            </select>
            <input
              className="systems-filters__field"
              placeholder="Filter by department…"
              value={filters.department}
              onChange={(e) => setFilters((f) => ({ ...f, department: e.target.value }))}
            />
            <select
              className="systems-filters__field"
              value={filters.assignedTo}
              onChange={(e) => setFilters((f) => ({ ...f, assignedTo: e.target.value }))}
            >
              <option value="">All Employees</option>
              {users.map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}
            </select>
            {activeFilterCount > 0 ? (
              <button type="button" className="systems-filters__clear" onClick={clearFilters}>
                Clear all filters
              </button>
            ) : null}
          </div>
        </div>

        <div className="systems-scroll-area scrollable-area">
          {loading ? (
            <div className="systems-loading">
              <Spinner className="h-10 w-10" />
            </div>
          ) : systems.length === 0 ? (
            <div className="systems-empty">
              <Banner severity="info">No systems found. Run migration from allocations or add a new system.</Banner>
            </div>
          ) : (
            <>
              <div className="systems-grid-panel" role="region" aria-label="Systems list">
                <div className="system-card-grid">
                  {systems.map((system) => {
                    const w = warrantyLabel(getWarrantyState(system));
                    return (
                      <div
                        key={system._id}
                        className="system-card"
                        onClick={() => openDetailsModal(system)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => e.key === 'Enter' && openDetailsModal(system)}
                      >
                        <div className="flex items-start justify-between">
                          <span className="system-card__id">{system.systemId}</span>
                          <QrCode className="h-4 w-4 text-gray-400 shrink-0" aria-hidden />
                        </div>
                        <p className="system-card__meta">
                          {systemCardMetaLabel(system.assetType)} · {system.primarySerialNumber || 'No serial'}
                        </p>
                        <div className="system-card__chips">
                          <span className={`system-card__chip ${statusChipClass(system.status)}`}>
                            {system.status}
                          </span>
                          <span className={`system-card__chip ${WARRANTY_CHIP_CLASS[w.color] || WARRANTY_CHIP_CLASS.default}`}>
                            {w.label}
                          </span>
                        </div>
                        <p className="system-card__assignee">{system.assignedTo?.name || 'Unassigned'}</p>
                        {system.department ? (
                          <p className="system-card__dept">{system.department}</p>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </div>
              {showScrollHint ? (
                <p className="systems-scroll-hint" aria-hidden="true">
                  Scroll to view all {systems.length} systems
                </p>
              ) : null}
            </>
          )}
        </div>
      </div>

      <UnifiedSystemDetailsModal
        open={detailsModalOpen}
        loading={viewLoading}
        system={activeSystem}
        warranty={activeWarranty}
        timeline={timeline}
        timelineLoading={timelineLoading}
        isAdmin={isAdmin}
        onClose={closeDetailsModal}
        onQr={() => setQrModalOpen(true)}
        onEdit={openEditFromDetails}
        onLogChange={openHwFromDetails}
        onManageHistory={() => setHistoryManagerOpen(true)}
      />

      {isAdmin ? (
        <AllocationHistoryManagerModal
          open={historyManagerOpen}
          onClose={() => setHistoryManagerOpen(false)}
          system={activeSystem}
          users={users}
          onUpdated={() => refreshActiveSystem()}
          showToast={(message, severity = 'info') => setSnackbar({ open: true, message, severity })}
        />
      ) : null}

      {/* Create */}
      <Modal
        open={createModalOpen}
        onClose={() => !saving && setCreateModalOpen(false)}
        wide
        title="Register New System"
        footer={(
          <>
            <button type="button" className={modalFooterBtn} onClick={() => setCreateModalOpen(false)} disabled={saving}>Cancel</button>
            <button type="button" className={modalFooterPrimary} onClick={() => handleSave(true)} disabled={saving}>
              {saving ? 'Creating…' : 'Create System'}
            </button>
          </>
        )}
      >
        <SystemFormFields form={form} setForm={setForm} users={users} inventory={inventory} />
      </Modal>

      {/* Edit */}
      <Modal
        open={editModalOpen}
        onClose={() => !saving && setEditModalOpen(false)}
        wide
        title={`Edit ${activeSystem?.systemId || 'System'}`}
        footer={(
          <>
            <button type="button" className={modalFooterBtn} onClick={() => setEditModalOpen(false)} disabled={saving}>Cancel</button>
            <button type="button" className={modalFooterPrimary} onClick={() => handleSave(false)} disabled={saving}>
              {saving ? 'Saving…' : 'Save Changes'}
            </button>
          </>
        )}
      >
        <SystemFormFields form={form} setForm={setForm} users={users} inventory={inventory} />
      </Modal>

      {/* Hardware change */}
      <Modal
        open={hwModalOpen}
        onClose={() => !saving && setHwModalOpen(false)}
        title="Log Hardware Change"
        footer={(
          <>
            <button type="button" className={modalFooterBtn} onClick={() => setHwModalOpen(false)} disabled={saving}>Cancel</button>
            <button type="button" className={modalFooterPrimary} onClick={handleHardwareChange} disabled={saving}>
              {saving ? 'Saving…' : 'Log Change'}
            </button>
          </>
        )}
      >
        <div className="space-y-3">
          <label className="block text-sm font-medium text-gray-700">
            Component *
            <input required className={fieldClass} value={hwForm.component} onChange={(e) => setHwForm((f) => ({ ...f, component: e.target.value }))} placeholder={HARDWARE_CHANGE_PLACEHOLDERS.component} />
          </label>
          <label className="block text-sm font-medium text-gray-700">
            Previous Value
            <input className={fieldClass} value={hwForm.previousValue} onChange={(e) => setHwForm((f) => ({ ...f, previousValue: e.target.value }))} placeholder={HARDWARE_CHANGE_PLACEHOLDERS.previousValue} />
          </label>
          <label className="block text-sm font-medium text-gray-700">
            New Value *
            <input required className={fieldClass} value={hwForm.newValue} onChange={(e) => setHwForm((f) => ({ ...f, newValue: e.target.value }))} placeholder={HARDWARE_CHANGE_PLACEHOLDERS.newValue} />
          </label>
          <label className="block text-sm font-medium text-gray-700">
            Reason
            <textarea className={fieldClass} rows={2} value={hwForm.reason} onChange={(e) => setHwForm((f) => ({ ...f, reason: e.target.value }))} placeholder={HARDWARE_CHANGE_PLACEHOLDERS.reason} />
          </label>
          <label className="block text-sm font-medium text-gray-700">
            Update spec field (optional)
            <select className={fieldClass} value={hwForm.specField} onChange={(e) => setHwForm((f) => ({ ...f, specField: e.target.value }))}>
              <option value="">None</option>
              <option value="ram">RAM</option>
              <option value="storage">Storage</option>
              <option value="processor">Processor</option>
              <option value="gpu">GPU</option>
            </select>
          </label>
        </div>
      </Modal>

      {/* QR */}
      <Modal
        open={qrModalOpen}
        onClose={() => setQrModalOpen(false)}
        title={`QR — ${activeSystem?.systemId || ''}`}
        footer={activeSystem ? (
          <>
            <button type="button" className={modalFooterBtn} onClick={() => setQrModalOpen(false)}>Close</button>
            <button
              type="button"
              className={modalFooterBtn}
              onClick={() => setRegenerateModalOpen(true)}
              disabled={regenerating}
            >
              <RefreshCw className={`h-4 w-4 ${regenerating ? 'animate-spin' : ''}`} aria-hidden />
              Regenerate
            </button>
          </>
        ) : null}
      >
        {activeSystem ? (
          <QrCodeCard
            system={activeSystem}
            onRegenerate={() => setRegenerateModalOpen(true)}
            regenerating={regenerating}
          />
        ) : null}
      </Modal>

      {/* Export confirm */}
      <Modal
        open={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        title="Export Systems"
        footer={(
          <>
            <button type="button" className={modalFooterBtn} onClick={() => setExportModalOpen(false)}>Cancel</button>
            <button type="button" className={modalFooterPrimary} onClick={handleExport}>Download CSV</button>
          </>
        )}
      >
        <div className="systems-modal-migrate">
          <p>Download a CSV export of all IT systems matching your current filters.</p>
        </div>
      </Modal>

      {/* Migrate */}
      <Modal
        open={migrateModalOpen}
        onClose={() => !migrating && setMigrateModalOpen(false)}
        title="Migrate from Allocations"
        footer={(
          <>
            <button type="button" className={modalFooterBtn} onClick={() => setMigrateModalOpen(false)} disabled={migrating}>Cancel</button>
            <button type="button" className={modalFooterPrimary} onClick={handleMigrate} disabled={migrating}>
              {migrating ? 'Migrating…' : 'Run migration'}
            </button>
          </>
        )}
      >
        <div className="systems-modal-migrate">
          <p>Import systems from existing allocations and IT inventory (CPUs/Laptops). Linked systems are skipped.</p>
        </div>
      </Modal>

      {/* Regenerate QR confirm */}
      <Modal
        open={regenerateModalOpen}
        onClose={() => !regenerating && setRegenerateModalOpen(false)}
        title="Regenerate QR Code"
        footer={(
          <>
            <button type="button" className={modalFooterBtn} onClick={() => setRegenerateModalOpen(false)} disabled={regenerating}>Cancel</button>
            <button type="button" className={modalFooterPrimary} onClick={handleRegenerateQr} disabled={regenerating}>
              {regenerating ? 'Regenerating…' : 'Regenerate'}
            </button>
          </>
        )}
      >
        <div className="systems-modal-migrate">
          <p>Generate a new QR code for {activeSystem?.systemId}. The previous code will stop working.</p>
        </div>
      </Modal>

      <Toast
        open={snackbar.open}
        message={snackbar.message}
        severity={snackbar.severity}
        onClose={() => setSnackbar((s) => ({ ...s, open: false }))}
      />
    </div>
  );
}

export default SystemsPage;
