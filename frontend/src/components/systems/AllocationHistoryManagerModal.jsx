import React, { useEffect, useMemo, useState } from 'react';
import Modal from '@/components/ui/Modal';
import api from '@/services/api';
import { fieldClass } from '@/components/systems/SystemFormFields';

const emptyForm = {
  assigned_to_user_id: '',
  start_date: '',
  end_date: '',
  department: '',
  role: '',
  notes: '',
  assignment_reason: '',
  is_current_assignment: false,
  is_manual_entry: true,
  imported_source: '',
};

function toInputDate(dateValue) {
  if (!dateValue) return '';
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

function AllocationHistoryManagerModal({
  open,
  onClose,
  system,
  users = [],
  onUpdated,
  showToast,
}) {
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [form, setForm] = useState(emptyForm);

  const selectedEntry = useMemo(
    () => entries.find((entry) => String(entry._id) === String(selectedId)) || null,
    [entries, selectedId]
  );

  const resetForm = () => {
    setSelectedId(null);
    setForm(emptyForm);
  };

  const loadHistory = async () => {
    if (!system?._id) return;
    setLoading(true);
    try {
      const { data } = await api.get(`/systems/${system._id}/full-history`);
      const list = Array.isArray(data.history) ? data.history : [];
      list.sort((a, b) => new Date(b.start_date || 0) - new Date(a.start_date || 0));
      setEntries(list);
    } catch (err) {
      showToast(err.response?.data?.message || 'Could not load full history.', 'error');
      setEntries([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      loadHistory();
      resetForm();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, system?._id]);

  const pickEntry = (entry) => {
    setSelectedId(entry._id);
    setForm({
      assigned_to_user_id: entry.assigned_to_user_id || '',
      start_date: toInputDate(entry.start_date),
      end_date: toInputDate(entry.end_date),
      department: entry.department || '',
      role: entry.role || '',
      notes: entry.notes || '',
      assignment_reason: entry.assignment_reason || '',
      is_current_assignment: Boolean(entry.is_current_assignment),
      is_manual_entry: Boolean(entry.is_manual_entry),
      imported_source: entry.imported_source || '',
    });
  };

  const formPayload = () => ({
    ...form,
    start_date: form.start_date || null,
    end_date: form.end_date || null,
    assigned_to_user_id: form.assigned_to_user_id || null,
    imported_source: form.imported_source || null,
  });

  const saveEntry = async ({ addAnother = false } = {}) => {
    if (!form.start_date) {
      showToast('Start date is required.', 'error');
      return;
    }
    if (form.end_date && form.end_date < form.start_date) {
      showToast('End date cannot be before start date.', 'error');
      return;
    }
    if (form.is_current_assignment) {
      const hasCurrent = entries.some((entry) => entry.is_current_assignment && String(entry._id) !== String(selectedId));
      if (hasCurrent) {
        const ok = window.confirm('Another current assignment exists. Save and automatically close the previous current assignment?');
        if (!ok) return;
      }
    }

    setSaving(true);
    try {
      if (selectedId) {
        await api.put(`/systems/history/${selectedId}`, formPayload());
        showToast('History entry updated.', 'success');
      } else {
        await api.post(`/systems/${system._id}/manual-history`, formPayload());
        showToast('History entry created.', 'success');
      }
      await loadHistory();
      onUpdated?.();
      if (addAnother) {
        resetForm();
      } else if (!selectedId) {
        resetForm();
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Could not save history entry.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const deleteEntry = async () => {
    if (!selectedEntry) return;
    const ok = window.confirm('Delete selected history entry? This action is audit-logged.');
    if (!ok) return;

    setSaving(true);
    try {
      await api.delete(`/systems/history/${selectedEntry._id}`);
      showToast('History entry deleted.', 'success');
      await loadHistory();
      resetForm();
      onUpdated?.();
    } catch (err) {
      showToast(err.response?.data?.message || 'Could not delete entry.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const rebuildTimeline = async () => {
    setSaving(true);
    try {
      await api.post(`/systems/${system._id}/rebuild-timeline`);
      showToast('Timeline rebuilt successfully.', 'success');
      await loadHistory();
      onUpdated?.();
    } catch (err) {
      showToast(err.response?.data?.message || 'Could not rebuild timeline.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => !saving && onClose()}
      wide
      title={`Allocation History Manager — ${system?.systemId || ''}`}
      footer={(
        <>
          <button type="button" className="systems-btn" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="button" className="systems-btn" onClick={rebuildTimeline} disabled={saving}>Rebuild Timeline</button>
        </>
      )}
    >
      <div className="history-manager">
        <div className="history-manager__left">
          <h3 className="history-manager__section-title">Chronological Preview</h3>
          {loading ? (
            <p className="text-sm text-gray-500">Loading history…</p>
          ) : entries.length ? (
            <ul className="history-manager__timeline">
              {entries.map((entry) => (
                <li key={entry._id}>
                  <button
                    type="button"
                    className={`history-manager__timeline-item ${String(selectedId) === String(entry._id) ? 'is-active' : ''}`}
                    onClick={() => pickEntry(entry)}
                  >
                    <div className="history-manager__timeline-row">
                      <strong>{entry.assigned_to_user_name || 'Unknown / Legacy'}</strong>
                      {entry.is_current_assignment ? <span className="history-chip history-chip--current">Current</span> : null}
                      {entry.is_manual_entry ? <span className="history-chip history-chip--manual">Manual</span> : null}
                      {entry.imported_source ? <span className="history-chip history-chip--imported">Imported</span> : null}
                    </div>
                    <div className="history-manager__timeline-meta">
                      {toInputDate(entry.start_date) || '—'} to {toInputDate(entry.end_date) || 'Present'}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-gray-500">No manual history yet.</p>
          )}
        </div>

        <div className="history-manager__right">
          <h3 className="history-manager__section-title">{selectedEntry ? 'Edit Entry' : 'Create Entry'}</h3>
          <div className="history-manager__form">
            <label className="history-manager__label">
              Employee/User
              <select
                className={fieldClass}
                value={form.assigned_to_user_id}
                onChange={(e) => setForm((s) => ({ ...s, assigned_to_user_id: e.target.value }))}
              >
                <option value="">Unknown / Legacy</option>
                {users.map((u) => (
                  <option key={u._id} value={u._id}>
                    {u.name} {u.employeeId ? `(${u.employeeId})` : ''}
                  </option>
                ))}
              </select>
            </label>

            <label className="history-manager__label">
              Assignment start date *
              <input className={fieldClass} type="date" value={form.start_date} onChange={(e) => setForm((s) => ({ ...s, start_date: e.target.value }))} />
            </label>

            <label className="history-manager__label">
              Assignment end date
              <input className={fieldClass} type="date" value={form.end_date} onChange={(e) => setForm((s) => ({ ...s, end_date: e.target.value }))} />
            </label>

            <label className="history-manager__label">
              Department
              <input className={fieldClass} value={form.department} onChange={(e) => setForm((s) => ({ ...s, department: e.target.value }))} />
            </label>

            <label className="history-manager__label">
              Role
              <input className={fieldClass} value={form.role} onChange={(e) => setForm((s) => ({ ...s, role: e.target.value }))} />
            </label>

            <label className="history-manager__label">
              Assignment reason
              <input className={fieldClass} value={form.assignment_reason} onChange={(e) => setForm((s) => ({ ...s, assignment_reason: e.target.value }))} />
            </label>

            <label className="history-manager__label">
              Notes
              <textarea className={fieldClass} rows={3} value={form.notes} onChange={(e) => setForm((s) => ({ ...s, notes: e.target.value }))} />
            </label>

            <label className="history-manager__label">
              Imported source (optional)
              <input className={fieldClass} value={form.imported_source} onChange={(e) => setForm((s) => ({ ...s, imported_source: e.target.value }))} />
            </label>

            <label className="history-manager__checkbox">
              <input type="checkbox" checked={form.is_current_assignment} onChange={(e) => setForm((s) => ({ ...s, is_current_assignment: e.target.checked, end_date: e.target.checked ? '' : s.end_date }))} />
              Mark as current assignment
            </label>

            <label className="history-manager__checkbox">
              <input type="checkbox" checked={form.is_manual_entry} onChange={(e) => setForm((s) => ({ ...s, is_manual_entry: e.target.checked }))} />
              Manual entry
            </label>
          </div>

          <div className="history-manager__actions">
            <button type="button" className="systems-btn systems-btn--primary" onClick={() => saveEntry()} disabled={saving}>
              {selectedEntry ? 'Update Entry' : 'Save Entry'}
            </button>
            {!selectedEntry ? (
              <button type="button" className="systems-btn" onClick={() => saveEntry({ addAnother: true })} disabled={saving}>Save & Add Another</button>
            ) : null}
            {selectedEntry ? (
              <button type="button" className="systems-btn" onClick={deleteEntry} disabled={saving}>Delete Entry</button>
            ) : null}
            <button type="button" className="systems-btn" onClick={resetForm} disabled={saving}>Cancel</button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

export default AllocationHistoryManagerModal;
