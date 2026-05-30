import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import api from '@/services/api';
import QrCodeCard from '@/components/systems/QrCodeCard';
import SystemFormFields, { fieldClass, HARDWARE_CHANGE_PLACEHOLDERS } from '@/components/systems/SystemFormFields';
import AllocationHistoryManagerModal from '@/components/systems/AllocationHistoryManagerModal';
import UnifiedSystemDetailsModal from '@/components/systems/UnifiedSystemDetailsModal';
import '../styles/SystemsPage.css';
import Spinner from '@/components/ui/Spinner';
import Modal from '@/components/ui/Modal';
import Toast from '@/components/ui/Toast';

const STATUS_OPTIONS_WARRANTY = {
  active: { label: 'Warranty active', color: 'success' },
  expiring_soon: { label: 'Expiring soon', color: 'warning' },
  expired: { label: 'Expired', color: 'error' },
  unknown: { label: 'No warranty data', color: 'default' },
};

function getWarrantyState(system) {
  if (!system?.warrantyExpiry) return 'unknown';
  const expiry = new Date(system.warrantyExpiry);
  if (expiry < new Date()) return 'expired';
  if ((expiry - new Date()) / 86400000 <= 90) return 'expiring_soon';
  return 'active';
}

function warrantyLabel(system) {
  const state = getWarrantyState(system);
  return STATUS_OPTIONS_WARRANTY[state] || STATUS_OPTIONS_WARRANTY.unknown;
}

function SystemDetailPage({ isNew = false }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const [system, setSystem] = useState(null);
  const [timeline, setTimeline] = useState([]);
  const [users, setUsers] = useState([]);
  const [inventory, setInventory] = useState([]);
  const [loading, setLoading] = useState(!isNew);
  const [timelineLoading, setTimelineLoading] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editOpen, setEditOpen] = useState(isNew);
  const [hwOpen, setHwOpen] = useState(false);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [historyManagerOpen, setHistoryManagerOpen] = useState(false);
  const [regenerateModalOpen, setRegenerateModalOpen] = useState(false);
  const user = (() => {
    try {
      return JSON.parse(sessionStorage.getItem('user') || 'null');
    } catch {
      return null;
    }
  })();
  const isAdmin = user?.role === 'admin';
  const [form, setForm] = useState({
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
  });
  const [hwForm, setHwForm] = useState({
    component: '',
    previousValue: '',
    newValue: '',
    reason: '',
    specField: '',
  });
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'info' });

  const loadTimeline = useCallback(async (systemId) => {
    setTimelineLoading(true);
    try {
      const { data } = await api.get(`/systems/${systemId}/history`);
      setTimeline(data.events || []);
    } catch {
      setTimeline([]);
    } finally {
      setTimelineLoading(false);
    }
  }, []);

  const loadSystem = useCallback(async () => {
    if (isNew) return;
    setLoading(true);
    try {
      const { data } = await api.get(`/systems/${id}`);
      setSystem(data.system);
      const s = data.system;
      setForm({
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
      });
      await loadTimeline(id);
    } catch {
      setSnackbar({ open: true, message: 'System not found.', severity: 'error' });
      navigate('/systems');
    } finally {
      setLoading(false);
    }
  }, [id, isNew, loadTimeline, navigate]);

  useEffect(() => {
    loadSystem();
    api.get('/systems/meta/assignees').then(({ data }) => setUsers(data || [])).catch(() => {});
    api.get('/inventory').then(({ data }) => setInventory(Array.isArray(data) ? data : [])).catch(() => {});
  }, [loadSystem]);

  const buildPayload = () => ({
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
  });

  const handleSave = async () => {
    setSaving(true);
    try {
      if (isNew) {
        const { data } = await api.post('/systems', buildPayload());
        setSnackbar({ open: true, message: 'System created.', severity: 'success' });
        navigate(`/systems/${data._id}`);
      } else {
        await api.put(`/systems/${id}`, buildPayload());
        setEditOpen(false);
        setSnackbar({ open: true, message: 'System updated.', severity: 'success' });
        loadSystem();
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
    setSaving(true);
    try {
      await api.post(`/systems/${id}/hardware-changes`, hwForm);
      setHwOpen(false);
      setHwForm({ component: '', previousValue: '', newValue: '', reason: '', specField: '' });
      setSnackbar({ open: true, message: 'Hardware change logged.', severity: 'success' });
      loadSystem();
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
    setRegenerateModalOpen(false);
    setRegenerating(true);
    try {
      const { data } = await api.post(`/systems/${id}/qr/regenerate`);
      setSystem(data.system);
      loadTimeline(id);
      setSnackbar({ open: true, message: 'QR code regenerated.', severity: 'success' });
    } catch {
      setSnackbar({ open: true, message: 'QR regeneration failed.', severity: 'error' });
    } finally {
      setRegenerating(false);
    }
  };

  const btn = 'systems-btn';
  const btnPrimary = 'systems-btn systems-btn--primary';

  if (loading && !isNew) {
    return (
      <div className="systems-page-container">
        <div className="systems-page">
          <div className="systems-loading">
            <Spinner className="h-10 w-10" />
          </div>
        </div>
      </div>
    );
  }

  if (isNew) {
    return (
      <div className="systems-page-container">
        <Modal
          open={editOpen}
          onClose={() => navigate('/systems')}
          wide
          title="Register New System"
          footer={(
            <>
              <button type="button" className={btn} onClick={() => navigate('/systems')} disabled={saving}>Cancel</button>
              <button type="button" className={btnPrimary} onClick={handleSave} disabled={saving}>
                {saving ? 'Creating…' : 'Create System'}
              </button>
            </>
          )}
        >
          <SystemFormFields form={form} setForm={setForm} users={users} inventory={inventory} />
        </Modal>
        <Toast open={snackbar.open} message={snackbar.message} severity={snackbar.severity} onClose={() => setSnackbar((s) => ({ ...s, open: false }))} />
      </div>
    );
  }

  if (!system) return null;

  return (
    <div className="systems-page-container">
      <UnifiedSystemDetailsModal
        open
        loading={false}
        system={system}
        warranty={warrantyLabel(system)}
        timeline={timeline}
        timelineLoading={timelineLoading}
        isAdmin={isAdmin}
        onClose={() => navigate('/systems')}
        onQr={() => setQrModalOpen(true)}
        onEdit={() => setEditOpen(true)}
        onLogChange={() => setHwOpen(true)}
        onManageHistory={() => setHistoryManagerOpen(true)}
      />

      <Modal
        open={editOpen}
        onClose={() => !saving && setEditOpen(false)}
        wide
        title="Edit System"
        footer={(
          <>
            <button type="button" className={btn} onClick={() => setEditOpen(false)} disabled={saving}>Cancel</button>
            <button type="button" className={btnPrimary} onClick={handleSave} disabled={saving}>
              {saving ? 'Saving…' : 'Save'}
            </button>
          </>
        )}
      >
        <SystemFormFields form={form} setForm={setForm} users={users} inventory={inventory} />
      </Modal>

      <Modal
        open={hwOpen}
        onClose={() => !saving && setHwOpen(false)}
        title="Log Hardware Change"
        footer={(
          <>
            <button type="button" className={btn} onClick={() => setHwOpen(false)} disabled={saving}>Cancel</button>
            <button type="button" className={btnPrimary} onClick={handleHardwareChange} disabled={saving}>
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

      <Modal
        open={qrModalOpen}
        onClose={() => setQrModalOpen(false)}
        title={`QR — ${system.systemId}`}
        footer={(
          <>
            <button type="button" className={btn} onClick={() => setQrModalOpen(false)}>Close</button>
            <button type="button" className={btn} onClick={() => setRegenerateModalOpen(true)} disabled={regenerating}>
              Regenerate
            </button>
          </>
        )}
      >
        <QrCodeCard
          system={system}
          onRegenerate={() => setRegenerateModalOpen(true)}
          regenerating={regenerating}
        />
      </Modal>

      <Modal
        open={regenerateModalOpen}
        onClose={() => !regenerating && setRegenerateModalOpen(false)}
        title="Regenerate QR Code"
        footer={(
          <>
            <button type="button" className={btn} onClick={() => setRegenerateModalOpen(false)} disabled={regenerating}>Cancel</button>
            <button type="button" className={btnPrimary} onClick={handleRegenerateQr} disabled={regenerating}>
              {regenerating ? 'Regenerating…' : 'Regenerate'}
            </button>
          </>
        )}
      >
        <div className="systems-modal-migrate">
          <p>Generate a new QR code. The previous code will stop working.</p>
        </div>
      </Modal>

      {isAdmin ? (
        <AllocationHistoryManagerModal
          open={historyManagerOpen}
          onClose={() => setHistoryManagerOpen(false)}
          system={system}
          users={users}
          onUpdated={() => loadSystem()}
          showToast={(message, severity = 'info') => setSnackbar({ open: true, message, severity })}
        />
      ) : null}

      <Toast open={snackbar.open} message={snackbar.message} severity={snackbar.severity} onClose={() => setSnackbar((s) => ({ ...s, open: false }))} />
    </div>
  );
}

export default SystemDetailPage;
