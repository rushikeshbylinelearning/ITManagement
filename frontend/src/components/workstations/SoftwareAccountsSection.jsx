import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Card,
  CardContent,
  Button,
  Badge,
  Input,
  Select,
  Textarea,
  Modal,
  Spinner,
  EmptyState,
  Pagination,
} from '@/components/ui';
import { KeyRound, Pencil, Plus, Search, Trash2, Upload } from 'lucide-react';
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

export function SoftwareAccountsSection({ canManage }) {
  const navigate = useNavigate();
  const [accounts, setAccounts] = useState([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);
  const [editing, setEditing] = useState(null);
  const [creating, setCreating] = useState(false);
  const fileRef = useRef(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const response = await softwareAccountsAPI.getAll({
        page,
        limit: PAGE_SIZE,
        search: search.trim() || undefined,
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
    const handle = setTimeout(() => {
      load();
    }, 200);
    return () => clearTimeout(handle);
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
    <div className="space-y-4">
      <Card padding={false}>
        <CardContent className="p-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal-400" />
              <Input
                value={search}
                placeholder="Search account, login ID, or subscription type..."
                className="!pl-9"
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
              />
            </div>
            {canManage && (
              <div className="flex flex-wrap gap-2">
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
                  Import Excel
                </Button>
                <Button
                  variant="primary"
                  leftIcon={<Plus className="h-4 w-4" />}
                  onClick={() => setCreating(true)}
                >
                  Add login
                </Button>
              </div>
            )}
          </div>
          <p className="mt-2 text-xs text-charcoal-500">
            {total} login record{total === 1 ? '' : 's'} · Passwords are never imported or stored in this system.
          </p>
        </CardContent>
      </Card>

      {importResult && (
        <Card>
          <CardContent className="space-y-2 text-sm">
            <div className="flex items-center justify-between">
              <p>
                <strong>{importResult.total}</strong> rows read from <em>{importResult.sheetName}</em>:{' '}
                {importResult.created} new, {importResult.updated} updated, {importResult.skipped.length} skipped.
              </p>
              <Button size="sm" variant="ghost" onClick={() => setImportResult(null)}>
                Dismiss
              </Button>
            </div>
            {importResult.firstNameMatches?.length > 0 && (
              <div>
                <p className="font-medium text-info-700">
                  {importResult.firstNameMatches.length} name(s) matched by first name only. Please check:
                </p>
                <ul className="mt-1 max-h-40 list-disc overflow-y-auto pl-5 text-charcoal-600">
                  {importResult.firstNameMatches.map((item, index) => (
                    <li key={`fn-${item.row}-${index}`}>
                      Row {item.row} ({item.account}): &quot;{item.name}&quot; → {item.matchedTo}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {importResult.unmatched.length > 0 && (
              <div>
                <p className="font-medium text-warning-700">
                  {importResult.unmatched.length} name(s) could not be matched to a user:
                </p>
                <ul className="mt-1 max-h-40 list-disc overflow-y-auto pl-5 text-charcoal-600">
                  {importResult.unmatched.map((item, index) => (
                    <li key={`${item.row}-${index}`}>
                      Row {item.row} ({item.account}): &quot;{item.name}&quot; — {item.reason}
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
          </CardContent>
        </Card>
      )}

      {loading ? (
        <div className="flex justify-center py-12">
          <Spinner size="lg" />
        </div>
      ) : accounts.length === 0 ? (
        <EmptyState
          icon={KeyRound}
          title="No logins yet"
          description={
            canManage
              ? 'Upload your Excel sheet (Sr. NO, Account, Login ID, Expiry, Subscription Type, Allocated to) or add a login manually.'
              : 'No software logins have been added yet.'
          }
          action={canManage ? true : undefined}
          actionLabel={canManage ? 'Import Excel' : undefined}
          onAction={canManage ? () => fileRef.current?.click() : undefined}
        />
      ) : (
        <>
          <Card padding={false}>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-surface-border text-sm">
                <thead className="bg-surface-muted text-left text-xs uppercase tracking-wide text-charcoal-500">
                  <tr>
                    <th className="px-4 py-3">Sr. No</th>
                    <th className="px-4 py-3">Account</th>
                    <th className="px-4 py-3">Login ID</th>
                    <th className="px-4 py-3">Subscription Type</th>
                    <th className="px-4 py-3">Expiry</th>
                    <th className="px-4 py-3">Allocated to</th>
                    {canManage && <th className="px-4 py-3 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-border">
                  {accounts.map((account) => (
                    <tr key={account._id}>
                      <td className="px-4 py-3 text-charcoal-500">{account.srNo || '—'}</td>
                      <td className="px-4 py-3 font-medium text-charcoal-900">{account.accountName}</td>
                      <td className="px-4 py-3">{account.loginId || '—'}</td>
                      <td className="px-4 py-3">{account.subscriptionType || '—'}</td>
                      <td className="px-4 py-3">
                        <Badge variant={expiryVariant(account.expiryDate, account.status)}>
                          {account.status === 'cancelled' ? 'Cancelled' : formatDate(account.expiryDate)}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        {account.allocatedTo?.length ? (
                          <div className="flex flex-wrap gap-1">
                            {account.allocatedTo.map((user) => (
                              <button
                                key={user._id}
                                type="button"
                                onClick={() => navigate(`/workstations/employee/${user._id}`)}
                                className="hover:opacity-80"
                                title={`Open ${user.name}'s full kit`}
                              >
                                <Badge variant="info">{user.name}</Badge>
                              </button>
                            ))}
                          </div>
                        ) : (
                          <span className="text-charcoal-500">Unallocated</span>
                        )}
                      </td>
                      {canManage && (
                        <td className="px-4 py-3">
                          <div className="flex justify-end gap-1">
                            <Button
                              size="sm"
                              variant="ghost"
                              leftIcon={<Pencil className="h-4 w-4" />}
                              onClick={() => setEditing(account)}
                            >
                              Edit
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              leftIcon={<Trash2 className="h-4 w-4" />}
                              onClick={() => handleDelete(account)}
                            >
                              Delete
                            </Button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {pages > 1 && (
            <div className="flex justify-center">
              <Pagination currentPage={page} totalPages={pages} onPageChange={setPage} />
            </div>
          )}
        </>
      )}

      {(creating || editing) && (
        <AccountFormModal
          account={editing}
          onClose={() => {
            setCreating(false);
            setEditing(null);
          }}
          onSaved={() => {
            setCreating(false);
            setEditing(null);
            load();
          }}
        />
      )}
    </div>
  );
}

function AccountFormModal({ account, onClose, onSaved }) {
  const isEdit = Boolean(account);
  const [form, setForm] = useState({
    srNo: account?.srNo || '',
    accountName: account?.accountName || '',
    loginId: account?.loginId || '',
    subscriptionType: account?.subscriptionType || '',
    expiryDate: account?.expiryDate ? new Date(account.expiryDate).toISOString().slice(0, 10) : '',
    status: account?.status || 'active',
    notes: account?.notes || '',
  });
  const [allocated, setAllocated] = useState(
    () => new Set((account?.allocatedTo || []).map((user) => String(user._id)))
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
      const payload = { ...form, allocatedTo: [...allocated] };
      if (isEdit) {
        await softwareAccountsAPI.update(account._id, payload);
      } else {
        await softwareAccountsAPI.create(payload);
      }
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
      title={isEdit ? `Edit login: ${account.accountName}` : 'Add software login'}
      size="lg"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="software-account-inline-form" loading={saving}>
            {isEdit ? 'Save changes' : 'Add login'}
          </Button>
        </div>
      }
    >
      <form id="software-account-inline-form" onSubmit={submit} className="space-y-4">
        {error && (
          <div className="rounded border border-danger-200 bg-danger-50 px-4 py-3 text-danger-700">
            {error}
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label="Sr. No"
            value={form.srNo}
            placeholder="Optional"
            onChange={(e) => setForm({ ...form, srNo: e.target.value })}
          />
          <Input
            label="Account"
            required
            value={form.accountName}
            placeholder="e.g. Adobe Creative Cloud, Zoom"
            onChange={(e) => setForm({ ...form, accountName: e.target.value })}
          />
          <Input
            label="Login ID"
            value={form.loginId}
            placeholder="e.g. design@company.com"
            onChange={(e) => setForm({ ...form, loginId: e.target.value })}
          />
          <Input
            label="Subscription type"
            value={form.subscriptionType}
            placeholder="e.g. Annual, Monthly"
            onChange={(e) => setForm({ ...form, subscriptionType: e.target.value })}
          />
          <Input
            label="Expiry"
            type="date"
            value={form.expiryDate}
            onChange={(e) => setForm({ ...form, expiryDate: e.target.value })}
          />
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
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="label">Allocated to ({allocated.size})</p>
            <div className="w-56">
              <Input
                placeholder="Filter people..."
                value={peopleSearch}
                onChange={(e) => setPeopleSearch(e.target.value)}
              />
            </div>
          </div>
          <div className="max-h-56 divide-y divide-surface-border overflow-y-auto rounded-lg border border-surface-border">
            {visiblePeople.map((user) => (
              <label
                key={user._id}
                className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-surface-muted"
              >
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

        <Textarea
          label="Notes"
          rows={2}
          value={form.notes}
          onChange={(e) => setForm({ ...form, notes: e.target.value })}
        />
      </form>
    </Modal>
  );
}

export default SoftwareAccountsSection;
