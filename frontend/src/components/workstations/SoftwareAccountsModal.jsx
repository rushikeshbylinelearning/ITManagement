import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Badge, Input, Select, Textarea, Modal, Spinner, EmptyState } from '@/components/ui';
import { Pencil, Trash2, Upload, KeyRound, Search } from 'lucide-react';
import { softwareAccountsAPI, usersAPI } from '@/services/api';
import { fetchAllPages } from '@/utils/fetchAllPages';

const PAGE_SIZE = 25;

const apiError = (error, fallback) =>
  error.response?.data?.msg ||
  error.response?.data?.error ||
  error.response?.data?.message ||
  fallback;

const formatDate = (value) => (value ? new Date(value).toLocaleDateString() : '—');

const expiryVariant = (date, status) => {
  if (status === 'cancelled') return 'gray';
  if (!date) return 'gray';
  const days = (new Date(date) - new Date()) / (1000 * 60 * 60 * 24);
  if (days < 0) return 'danger';
  if (days <= 30) return 'warning';
  return 'success';
};

/**
 * Staff-only: list, import, edit and delete software / service logins.
 * Passwords are not stored or shown.
 */
export function SoftwareAccountsModal({ onClose, canManage }) {
  const [accounts, setAccounts] = useState([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);
  const [editing, setEditing] = useState(null);
  const fileRef = useRef(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const response = await softwareAccountsAPI.getAll({
        page,
        limit: PAGE_SIZE,
        search: search || undefined,
      });
      setAccounts(response.data.accounts || []);
      setTotal(response.data.pagination?.total || 0);
      setPages(response.data.pagination?.pages || 1);
    } catch (error) {
      alert(apiError(error, 'Could not load logins'));
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => {
    load();
  }, [load]);

  const handleImport = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setImporting(true);
    setImportResult(null);
    try {
      const response = await softwareAccountsAPI.importExcel(file);
      setImportResult(response.data.result);
      setPage(1);
      load();
    } catch (error) {
      alert(apiError(error, 'Import failed'));
    } finally {
      setImporting(false);
      event.target.value = '';
    }
  };

  const handleDelete = async (account) => {
    if (!confirm(`Delete the login record for "${account.accountName}"?`)) return;
    try {
      await softwareAccountsAPI.delete(account._id);
      load();
    } catch (error) {
      alert(apiError(error, 'Could not delete'));
    }
  };

  return (
    <Modal isOpen onClose={onClose} title="Software and service logins" size="xl">
      <div className="space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="pointer-events-none absolute left-3 top-9 h-4 w-4 text-charcoal-400" />
            <Input
              label="Search"
              value={search}
              placeholder="Account, login ID or subscription"
              className="pl-9"
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
            />
          </div>
          {canManage && (
            <>
              <input
                ref={fileRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={handleImport}
              />
              <Button
                variant="outline"
                leftIcon={<Upload className="h-4 w-4" />}
                loading={importing}
                onClick={() => fileRef.current?.click()}
              >
                Import logins (Excel)
              </Button>
            </>
          )}
        </div>

        {importResult && (
          <div className="space-y-2 rounded-lg border border-surface-border p-3 text-sm">
            <p>
              <strong>{importResult.total}</strong> rows read from <em>{importResult.sheetName}</em>:{' '}
              {importResult.created} new, {importResult.updated} updated, {importResult.skipped.length} skipped.
            </p>
            {importResult.unmatched.length > 0 && (
              <div>
                <p className="font-medium text-warning-700">
                  {importResult.unmatched.length} name(s) could not be matched to a user:
                </p>
                <ul className="mt-1 max-h-40 overflow-y-auto list-disc pl-5 text-charcoal-600">
                  {importResult.unmatched.map((item, index) => (
                    <li key={`${item.row}-${index}`}>
                      Row {item.row} ({item.account}): "{item.name}" — {item.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {importResult.warnings.map((warning) => (
              <p key={warning} className="text-charcoal-500">
                {warning}
              </p>
            ))}
          </div>
        )}

        {loading ? (
          <div className="flex justify-center py-10">
            <Spinner />
          </div>
        ) : accounts.length === 0 ? (
          <EmptyState
            icon={KeyRound}
            title="No logins yet"
            description={canManage ? 'Import the logins Excel to get started' : 'Nothing has been imported yet'}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-surface-border text-sm">
              <thead className="bg-surface-muted text-left text-xs uppercase tracking-wide text-charcoal-500">
                <tr>
                  <th className="px-3 py-2">Account</th>
                  <th className="px-3 py-2">Login ID</th>
                  <th className="px-3 py-2">Subscription</th>
                  <th className="px-3 py-2">Expiry</th>
                  <th className="px-3 py-2">Allocated to</th>
                  <th className="px-3 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-border">
                {accounts.map((account) => (
                  <tr key={account._id}>
                    <td className="px-3 py-2 font-medium">{account.accountName}</td>
                    <td className="px-3 py-2">{account.loginId || '—'}</td>
                    <td className="px-3 py-2">{account.subscriptionType || '—'}</td>
                    <td className="px-3 py-2">
                      <Badge variant={expiryVariant(account.expiryDate, account.status)}>
                        {account.status === 'cancelled' ? 'Cancelled' : formatDate(account.expiryDate)}
                      </Badge>
                    </td>
                    <td className="px-3 py-2">
                      {account.allocatedTo?.length ? (
                        <div className="flex flex-wrap gap-1">
                          {account.allocatedTo.map((user) => (
                            <Badge key={user._id} variant="info">
                              {user.name}
                            </Badge>
                          ))}
                        </div>
                      ) : (
                        <span className="text-charcoal-500">Unallocated</span>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      {canManage && (
                        <div className="flex justify-end gap-1">
                          <Button size="sm" variant="ghost" leftIcon={<Pencil className="h-4 w-4" />} onClick={() => setEditing(account)}>
                            Edit
                          </Button>
                          <Button size="sm" variant="ghost" leftIcon={<Trash2 className="h-4 w-4" />} onClick={() => handleDelete(account)}>
                            Delete
                          </Button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex items-center justify-between text-sm text-charcoal-500">
          <span>{total} login record(s)</span>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Previous
            </Button>
            <span className="self-center">
              Page {page} of {pages}
            </span>
            <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
              Next
            </Button>
          </div>
        </div>
      </div>

      {editing && (
        <EditLoginModal
          account={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            load();
          }}
        />
      )}
    </Modal>
  );
}

function EditLoginModal({ account, onClose, onSaved }) {
  const [form, setForm] = useState({
    accountName: account.accountName || '',
    loginId: account.loginId || '',
    subscriptionType: account.subscriptionType || '',
    expiryDate: account.expiryDate ? new Date(account.expiryDate).toISOString().slice(0, 10) : '',
    status: account.status || 'active',
    notes: account.notes || '',
  });
  const [allocated, setAllocated] = useState(
    () => new Set((account.allocatedTo || []).map((user) => String(user._id)))
  );
  const [people, setPeople] = useState([]);
  const [peopleSearch, setPeopleSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchAllPages(usersAPI.getAll, { isActive: true }, { itemsKey: 'users' })
      .then((users) => setPeople(users))
      .catch(() => setError('Could not load the employee list'));
  }, []);

  const toggle = (id) =>
    setAllocated((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const visiblePeople = people.filter((user) => {
    const q = peopleSearch.trim().toLowerCase();
    if (!q) return true;
    return [user.name, user.email, user.referenceCode].some((value) =>
      String(value || '').toLowerCase().includes(q)
    );
  });

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await softwareAccountsAPI.update(account._id, {
        ...form,
        allocatedTo: [...allocated],
      });
      onSaved();
    } catch (err) {
      setError(apiError(err, 'Could not save'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={`Edit login: ${account.accountName}`}
      size="lg"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="software-account-form" loading={saving}>
            Save
          </Button>
        </div>
      }
    >
      <form id="software-account-form" onSubmit={submit} className="space-y-4">
        {error && (
          <div className="rounded border border-danger-200 bg-danger-50 px-4 py-3 text-danger-700">{error}</div>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label="Account" required value={form.accountName} onChange={(e) => setForm({ ...form, accountName: e.target.value })} />
          <Input label="Login ID" value={form.loginId} onChange={(e) => setForm({ ...form, loginId: e.target.value })} />
          <Input label="Subscription type" value={form.subscriptionType} onChange={(e) => setForm({ ...form, subscriptionType: e.target.value })} />
          <Input label="Expiry" type="date" value={form.expiryDate} onChange={(e) => setForm({ ...form, expiryDate: e.target.value })} />
          <Select
            label="Status"
            value={form.status}
            onChange={(e) => setForm({ ...form, status: e.target.value })}
            options={[
              { value: 'active', label: 'Active' },
              { value: 'expired', label: 'Expired' },
              { value: 'cancelled', label: 'Cancelled' },
            ]}
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="label">Allocated to ({allocated.size})</p>
            <Input
              placeholder="Filter people"
              value={peopleSearch}
              onChange={(e) => setPeopleSearch(e.target.value)}
            />
          </div>
          <div className="max-h-56 overflow-y-auto rounded-lg border border-surface-border divide-y divide-surface-border">
            {visiblePeople.map((user) => (
              <label key={user._id} className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-surface-muted">
                <input
                  type="checkbox"
                  checked={allocated.has(String(user._id))}
                  onChange={() => toggle(String(user._id))}
                />
                <span className="font-medium">{user.name}</span>
                <span className="text-charcoal-500">{user.referenceCode || user.email}</span>
              </label>
            ))}
            {visiblePeople.length === 0 && (
              <p className="px-3 py-4 text-sm text-charcoal-500">No matching employees</p>
            )}
          </div>
        </div>

        <Textarea label="Notes" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
      </form>
    </Modal>
  );
}

export default SoftwareAccountsModal;
