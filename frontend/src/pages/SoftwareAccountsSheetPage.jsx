import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus,
  Trash2,
  Save,
  RotateCcw,
  Upload,
  Download,
  Copy,
  Search,
  Check,
  X,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  FileSpreadsheet,
  Users,
  AlertCircle,
  Columns,
} from 'lucide-react';
import { PageLayout, Button, Spinner } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import { softwareAccountsAPI, usersAPI } from '@/services/api';
import { fetchAllPages } from '@/utils/fetchAllPages';

const DEFAULT_COLUMNS = [
  { key: 'srNo', label: 'Sr. No', width: 'w-20 min-w-[76px]', type: 'text', builtIn: true },
  { key: 'accountName', label: 'Account *', width: 'w-52 min-w-[200px]', type: 'text', builtIn: true, required: true },
  { key: 'loginId', label: 'Login ID', width: 'w-56 min-w-[210px]', type: 'text', builtIn: true },
  { key: 'subscriptionType', label: 'Subscription Type', width: 'w-44 min-w-[165px]', type: 'text', builtIn: true },
  { key: 'expiryDate', label: 'Expiry Date', width: 'w-36 min-w-[145px]', type: 'date', builtIn: true },
  { key: 'status', label: 'Status', width: 'w-32 min-w-[120px]', type: 'select', builtIn: true },
  { key: 'allocatedTo', label: 'Allocated To', width: 'w-56 min-w-[220px]', type: 'users', builtIn: true },
  { key: 'notes', label: 'Notes', width: 'w-64 min-w-[220px]', type: 'text', builtIn: true },
];

const HIDDEN_COLS_STORAGE_KEY = 'byline-accounts-sheet-hidden-cols';
const CUSTOM_COLS_STORAGE_KEY = 'byline-accounts-sheet-custom-cols';

const STATUS_OPTIONS = ['active', 'cancelled', 'expired'];

const STATUS_STYLES = {
  active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  cancelled: 'bg-charcoal-100 text-charcoal-600 border-charcoal-200',
  expired: 'bg-rose-50 text-rose-700 border-rose-200',
};

const getExcelColumnLetter = (index) => {
  let n = index;
  let letter = '';
  while (n >= 0) {
    letter = String.fromCharCode((n % 26) + 65) + letter;
    n = Math.floor(n / 26) - 1;
  }
  return letter;
};

const apiError = (error, fallback) =>
  error?.response?.data?.msg ||
  error?.response?.data?.error ||
  error?.response?.data?.message ||
  fallback;

const toDateInput = (value) => {
  if (!value) return '';
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
};

let localRowCounter = 1;
const createBlankRow = (nextSrNo = '') => ({
  _rowId: `new-${Date.now()}-${localRowCounter++}`,
  _id: null,
  _isNew: true,
  _dirty: true,
  _error: '',
  srNo: nextSrNo ? String(nextSrNo) : '',
  accountName: '',
  loginId: '',
  subscriptionType: '',
  expiryDate: '',
  status: 'active',
  allocatedTo: [],
  notes: '',
  customFields: {},
});

const accountToRow = (account) => ({
  _rowId: account._id,
  _id: account._id,
  _isNew: false,
  _dirty: false,
  _error: '',
  srNo: account.srNo || '',
  accountName: account.accountName || '',
  loginId: account.loginId || '',
  subscriptionType: account.subscriptionType || '',
  expiryDate: toDateInput(account.expiryDate),
  status: account.status || 'active',
  allocatedTo: (account.allocatedTo || []).map((u) => (typeof u === 'string' ? u : u._id)),
  notes: account.notes || '',
  customFields:
    account.customFields && typeof account.customFields === 'object'
      ? { ...account.customFields }
      : {},
});

const csvEscape = (value) => {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
  return str;
};

const loadStoredJson = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

function AllocatedUsersCell({
  selectedIds,
  usersMap,
  allUsers,
  canManage,
  onChange,
  onFocusCell,
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const selectedUsers = selectedIds
    .map((id) => usersMap.get(id))
    .filter(Boolean);

  const filteredUsers = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allUsers.slice(0, 60);
    return allUsers
      .filter((u) => {
        const hay = `${u.name || ''} ${u.fullName || ''} ${u.email || ''} ${u.referenceCode || ''}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 60);
  }, [allUsers, query]);

  const toggleUser = (id) => {
    if (!canManage) return;
    const exists = selectedIds.includes(id);
    const next = exists ? selectedIds.filter((item) => item !== id) : [...selectedIds, id];
    onChange(next);
  };

  return (
    <div ref={containerRef} className="relative h-full w-full">
      <button
        type="button"
        onClick={() => {
          onFocusCell();
          if (canManage) setOpen((prev) => !prev);
        }}
        className={`flex h-full min-h-[34px] w-full items-center gap-1 overflow-hidden px-2 py-1 text-left text-xs ${
          canManage ? 'cursor-pointer hover:bg-info-50/40' : 'cursor-default'
        }`}
        title={selectedUsers.map((u) => u.name || u.fullName || u.email).join(', ') || 'Unassigned'}
      >
        {selectedUsers.length === 0 ? (
          <span className="text-charcoal-400">—</span>
        ) : (
          <div className="flex flex-wrap items-center gap-1 overflow-hidden">
            {selectedUsers.slice(0, 2).map((u) => (
              <span
                key={u._id}
                className="inline-flex max-w-[110px] items-center truncate rounded border border-info-200/80 bg-info-50 px-1.5 py-0.5 text-[11px] font-medium text-info-800"
              >
                {u.name || u.fullName || u.email}
              </span>
            ))}
            {selectedUsers.length > 2 && (
              <span className="rounded bg-charcoal-100 px-1.5 py-0.5 text-[11px] font-medium text-charcoal-700">
                +{selectedUsers.length - 2}
              </span>
            )}
          </div>
        )}
      </button>

      {open && canManage && (
        <div className="absolute left-0 top-full z-40 mt-0.5 w-72 rounded-lg border border-surface-border bg-white p-2 shadow-xl">
          <div className="mb-2 flex items-center gap-1.5 rounded border border-surface-border bg-surface px-2 py-1">
            <Search className="h-3.5 w-3.5 text-charcoal-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search employee..."
              autoFocus
              className="w-full bg-transparent text-xs text-charcoal-900 outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="text-charcoal-400 hover:text-charcoal-600"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          <div className="max-h-48 space-y-0.5 overflow-y-auto">
            {filteredUsers.length === 0 ? (
              <p className="py-3 text-center text-xs text-charcoal-400">No employees found</p>
            ) : (
              filteredUsers.map((u) => {
                const checked = selectedIds.includes(u._id);
                return (
                  <button
                    key={u._id}
                    type="button"
                    onClick={() => toggleUser(u._id)}
                    className={`flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs transition-colors ${
                      checked ? 'bg-info-50 text-info-900' : 'text-charcoal-700 hover:bg-surface-muted'
                    }`}
                  >
                    <span
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                        checked
                          ? 'border-info-600 bg-info-600 text-white'
                          : 'border-charcoal-300 bg-white'
                      }`}
                    >
                      {checked && <Check className="h-3 w-3" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{u.name || u.fullName}</p>
                      <p className="truncate text-[10px] text-charcoal-400">
                        {u.referenceCode ? `${u.referenceCode} · ` : ''}
                        {u.email}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <div className="mt-2 flex items-center justify-between border-t border-surface-border pt-1.5">
            <button
              type="button"
              onClick={() => onChange([])}
              className="text-[11px] text-charcoal-500 hover:text-danger-600"
            >
              Clear all
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded bg-charcoal-800 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-charcoal-700"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function SoftwareAccountsSheetPage() {
  const { isAdmin, isManager, isSuperAdmin } = useAuth();
  const canManage = isAdmin || isManager || isSuperAdmin;

  const [rows, setRows] = useState([]);
  const [originalRows, setOriginalRows] = useState([]);
  const [allUsers, setAllUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [importing, setImporting] = useState(false);

  const [hiddenBuiltInKeys, setHiddenBuiltInKeys] = useState(() =>
    loadStoredJson(HIDDEN_COLS_STORAGE_KEY, [])
  );
  const [customColumns, setCustomColumns] = useState(() =>
    loadStoredJson(CUSTOM_COLS_STORAGE_KEY, [])
  );

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });
  const [selectedRowIds, setSelectedRowIds] = useState(new Set());
  const [activeCell, setActiveCell] = useState({ rowId: null, colKey: null });
  const [banner, setBanner] = useState(null);

  const fileInputRef = useRef(null);
  const cellRefs = useRef(new Map());

  useEffect(() => {
    try {
      localStorage.setItem(HIDDEN_COLS_STORAGE_KEY, JSON.stringify(hiddenBuiltInKeys));
    } catch {
      // ignore storage errors
    }
  }, [hiddenBuiltInKeys]);

  useEffect(() => {
    try {
      localStorage.setItem(CUSTOM_COLS_STORAGE_KEY, JSON.stringify(customColumns));
    } catch {
      // ignore storage errors
    }
  }, [customColumns]);

  const columns = useMemo(() => {
    const hiddenSet = new Set(hiddenBuiltInKeys);
    const visibleBuiltIns = DEFAULT_COLUMNS.filter(
      (col) => col.required || !hiddenSet.has(col.key)
    );
    const combined = [
      ...visibleBuiltIns,
      ...customColumns.map((col) => ({
        key: col.key,
        label: col.label,
        width: 'w-44 min-w-[160px]',
        type: 'text',
        builtIn: false,
      })),
    ];
    return combined.map((col, idx) => ({
      ...col,
      letter: getExcelColumnLetter(idx),
    }));
  }, [hiddenBuiltInKeys, customColumns]);

  const usersMap = useMemo(() => {
    const map = new Map();
    allUsers.forEach((u) => map.set(u._id, u));
    return map;
  }, [allUsers]);

  const showBanner = useCallback((type, message) => {
    setBanner({ type, message });
  }, []);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [accountsList, usersList] = await Promise.all([
        fetchAllPages((params) => softwareAccountsAPI.getAll(params), {}, { itemsKey: 'accounts' }),
        fetchAllPages((params) => usersAPI.getAll(params), {}, { itemsKey: 'users' }).catch(() => []),
      ]);
      const mapped = accountsList.map(accountToRow);
      setRows(mapped);
      setOriginalRows(mapped);
      setAllUsers(usersList);
      setSelectedRowIds(new Set());

      // Discover any customFields keys stored on records and ensure they appear as columns
      const discoveredKeys = new Set();
      mapped.forEach((row) => {
        Object.keys(row.customFields || {}).forEach((k) => discoveredKeys.add(k));
      });
      if (discoveredKeys.size > 0) {
        setCustomColumns((prev) => {
          const existingKeys = new Set(prev.map((c) => c.key));
          const additions = [...discoveredKeys]
            .filter((k) => !existingKeys.has(k))
            .map((k) => ({ key: k, label: k }));
          return additions.length ? [...prev, ...additions] : prev;
        });
      }
    } catch (error) {
      showBanner('error', apiError(error, 'Could not load accounts sheet'));
    } finally {
      setLoading(false);
    }
  }, [showBanner]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const getCellValue = useCallback((row, col) => {
    if (!col) return '';
    return col.builtIn ? row[col.key] ?? '' : row.customFields?.[col.key] ?? '';
  }, []);

  const dirtyRows = useMemo(
    () => rows.filter((r) => r._dirty || r._isNew),
    [rows]
  );

  const visibleRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = rows.filter((row) => {
      if (statusFilter !== 'all' && row.status !== statusFilter) return false;
      if (!q) return true;
      const userNames = row.allocatedTo
        .map((id) => {
          const u = usersMap.get(id);
          return u ? `${u.name || ''} ${u.fullName || ''} ${u.email || ''}` : '';
        })
        .join(' ');
      const customVals = Object.values(row.customFields || {}).join(' ');
      const haystack = [
        row.srNo,
        row.accountName,
        row.loginId,
        row.subscriptionType,
        row.expiryDate,
        row.status,
        row.notes,
        userNames,
        customVals,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });

    if (sortConfig.key) {
      const { key, direction } = sortConfig;
      const sortCol = columns.find((c) => c.key === key);
      const mult = direction === 'asc' ? 1 : -1;
      list = [...list].sort((a, b) => {
        if (a._isNew !== b._isNew) return a._isNew ? 1 : -1;
        if (key === 'allocatedTo') {
          return (a.allocatedTo.length - b.allocatedTo.length) * mult;
        }
        const va = getCellValue(a, sortCol);
        const vb = getCellValue(b, sortCol);
        if (key === 'srNo') {
          const na = Number(va);
          const nb = Number(vb);
          if (!Number.isNaN(na) && !Number.isNaN(nb) && va !== '' && vb !== '') {
            return (na - nb) * mult;
          }
        }
        return String(va).localeCompare(String(vb), undefined, { sensitivity: 'base' }) * mult;
      });
    }
    return list;
  }, [rows, search, statusFilter, sortConfig, usersMap, columns, getCellValue]);

  const focusCell = useCallback((rowId, colKey) => {
    setActiveCell({ rowId, colKey });
    requestAnimationFrame(() => {
      const el = cellRefs.current.get(`${rowId}:${colKey}`);
      if (el && typeof el.focus === 'function') {
        el.focus();
        if (typeof el.select === 'function' && el.tagName === 'INPUT' && el.type === 'text') {
          el.select();
        }
      }
    });
  }, []);

  const updateCell = useCallback((rowId, col, value) => {
    setRows((prev) =>
      prev.map((row) => {
        if (row._rowId !== rowId) return row;
        if (col.builtIn) {
          return { ...row, [col.key]: value, _dirty: true, _error: '' };
        }
        return {
          ...row,
          customFields: { ...(row.customFields || {}), [col.key]: value },
          _dirty: true,
          _error: '',
        };
      })
    );
  }, []);

  const addRows = useCallback(
    (count = 1) => {
      if (!canManage) return;
      const numericSrs = rows
        .map((r) => Number(r.srNo))
        .filter((n) => !Number.isNaN(n) && n > 0);
      let nextSr = numericSrs.length ? Math.max(...numericSrs) + 1 : rows.length + 1;

      const created = Array.from({ length: count }, () => createBlankRow(nextSr++));
      setRows((prev) => [...prev, ...created]);
      focusCell(created[0]._rowId, 'accountName');
    },
    [canManage, rows, focusCell]
  );

  const handleAddColumn = useCallback(() => {
    if (!canManage) return;
    const rawName = window.prompt('Enter new column name (e.g. Department, Cost, Billing Cycle):');
    if (!rawName) return;
    const label = rawName.trim();
    if (!label) return;

    const alreadyExists = columns.some(
      (c) => c.label.toLowerCase() === label.toLowerCase() || c.key.toLowerCase() === label.toLowerCase()
    );
    if (alreadyExists) {
      showBanner('error', `Column "${label}" already exists.`);
      return;
    }

    setCustomColumns((prev) => [...prev, { key: label, label }]);
    showBanner('info', `Added column "${label}". Enter values and click Save Changes.`);
  }, [canManage, columns, showBanner]);

  const handleDeleteColumn = useCallback(
    (col) => {
      if (!canManage || !col) return;
      if (col.required) {
        showBanner('error', `"${col.label}" is required and cannot be deleted.`);
        return;
      }

      if (col.builtIn) {
        if (!window.confirm(`Remove column "${col.label}" from the sheet? (You can restore it anytime.)`)) {
          return;
        }
        setHiddenBuiltInKeys((prev) => (prev.includes(col.key) ? prev : [...prev, col.key]));
        if (activeCell.colKey === col.key) {
          setActiveCell((prev) => ({ ...prev, colKey: null }));
        }
        showBanner('info', `Removed column "${col.label}". Click "Restore Columns" to bring it back.`);
      } else {
        if (!window.confirm(`Delete custom column "${col.label}" and its values from the sheet?`)) {
          return;
        }
        setCustomColumns((prev) => prev.filter((c) => c.key !== col.key));
        setRows((prev) =>
          prev.map((row) => {
            if (!row.customFields || !(col.key in row.customFields)) return row;
            const nextCustom = { ...row.customFields };
            delete nextCustom[col.key];
            return { ...row, customFields: nextCustom, _dirty: true };
          })
        );
        if (activeCell.colKey === col.key) {
          setActiveCell((prev) => ({ ...prev, colKey: null }));
        }
        showBanner('info', `Deleted column "${col.label}". Click Save Changes if rows had values in it.`);
      }
    },
    [canManage, activeCell.colKey, showBanner]
  );

  const handleRestoreColumns = useCallback(() => {
    setHiddenBuiltInKeys([]);
    showBanner('info', 'Restored all default columns.');
  }, [showBanner]);

  const duplicateSelected = useCallback(() => {
    if (!canManage || selectedRowIds.size === 0) return;
    const toClone = rows.filter((r) => selectedRowIds.has(r._rowId));
    if (!toClone.length) return;

    const numericSrs = rows
      .map((r) => Number(r.srNo))
      .filter((n) => !Number.isNaN(n) && n > 0);
    let nextSr = numericSrs.length ? Math.max(...numericSrs) + 1 : rows.length + 1;

    const clones = toClone.map((src) => ({
      ...src,
      _rowId: `new-${Date.now()}-${localRowCounter++}`,
      _id: null,
      _isNew: true,
      _dirty: true,
      _error: '',
      srNo: String(nextSr++),
      allocatedTo: [...src.allocatedTo],
      customFields: { ...(src.customFields || {}) },
    }));

    setRows((prev) => [...prev, ...clones]);
    setSelectedRowIds(new Set(clones.map((c) => c._rowId)));
    showBanner('info', `Duplicated ${clones.length} row${clones.length === 1 ? '' : 's'}. Click Save Changes to persist.`);
  }, [canManage, rows, selectedRowIds, showBanner]);

  const handleDeleteRows = useCallback(
    async (rowIdsToDelete) => {
      if (!canManage || !rowIdsToDelete.length) return;
      const targetSet = new Set(rowIdsToDelete);
      const targets = rows.filter((r) => targetSet.has(r._rowId));
      const persistedIds = targets.filter((r) => !r._isNew && r._id).map((r) => r._id);

      if (persistedIds.length > 0) {
        const confirmed = window.confirm(
          `Delete ${targets.length} row${targets.length === 1 ? '' : 's'} (${persistedIds.length} saved in database)? This cannot be undone.`
        );
        if (!confirmed) return;
      }

      try {
        setDeleting(true);
        if (persistedIds.length === 1) {
          await softwareAccountsAPI.delete(persistedIds[0]);
        } else if (persistedIds.length > 1) {
          await softwareAccountsAPI.bulkDelete(persistedIds);
        }

        setRows((prev) => prev.filter((r) => !targetSet.has(r._rowId)));
        setOriginalRows((prev) => prev.filter((r) => !targetSet.has(r._rowId)));
        setSelectedRowIds((prev) => {
          const next = new Set(prev);
          rowIdsToDelete.forEach((id) => next.delete(id));
          return next;
        });
        if (targetSet.has(activeCell.rowId)) {
          setActiveCell({ rowId: null, colKey: null });
        }
        showBanner(
          'success',
          `Deleted ${targets.length} row${targets.length === 1 ? '' : 's'}.`
        );
      } catch (error) {
        showBanner('error', apiError(error, 'Could not delete selected rows'));
      } finally {
        setDeleting(false);
      }
    },
    [canManage, rows, activeCell.rowId, showBanner]
  );

  const handleSaveAll = useCallback(async () => {
    if (!canManage || dirtyRows.length === 0) return;

    const invalidIds = new Set();
    dirtyRows.forEach((row) => {
      if (!String(row.accountName || '').trim()) {
        invalidIds.add(row._rowId);
      }
    });

    if (invalidIds.size > 0) {
      setRows((prev) =>
        prev.map((row) =>
          invalidIds.has(row._rowId)
            ? { ...row, _error: 'Account name is required' }
            : row
        )
      );
      showBanner(
        'error',
        `${invalidIds.size} row${invalidIds.size === 1 ? '' : 's'} missing required Account name.`
      );
      return;
    }

    setSaving(true);
    let createdCount = 0;
    let updatedCount = 0;
    const failedMap = new Map();
    const savedMap = new Map();

    for (const row of dirtyRows) {
      const payload = {
        srNo: row.srNo.trim(),
        accountName: row.accountName.trim(),
        loginId: row.loginId.trim(),
        subscriptionType: row.subscriptionType.trim(),
        expiryDate: row.expiryDate || '',
        status: row.status || 'active',
        allocatedTo: row.allocatedTo || [],
        notes: row.notes.trim(),
        customFields: row.customFields || {},
      };

      try {
        if (row._isNew) {
          const res = await softwareAccountsAPI.create(payload);
          savedMap.set(row._rowId, accountToRow(res.data.account));
          createdCount += 1;
        } else {
          const res = await softwareAccountsAPI.update(row._id, payload);
          savedMap.set(row._rowId, accountToRow(res.data.account));
          updatedCount += 1;
        }
      } catch (error) {
        failedMap.set(row._rowId, apiError(error, 'Save failed'));
      }
    }

    setRows((prev) =>
      prev.map((row) => {
        if (savedMap.has(row._rowId)) return savedMap.get(row._rowId);
        if (failedMap.has(row._rowId)) return { ...row, _error: failedMap.get(row._rowId) };
        return row;
      })
    );

    if (failedMap.size === 0) {
      setOriginalRows((prev) => {
        const nextById = new Map(prev.map((r) => [r._rowId, r]));
        savedMap.forEach((savedRow, oldRowId) => {
          nextById.delete(oldRowId);
          nextById.set(savedRow._rowId, savedRow);
        });
        return Array.from(nextById.values());
      });
      showBanner(
        'success',
        `Saved sheet: ${createdCount} created, ${updatedCount} updated.`
      );
    } else {
      showBanner(
        'error',
        `Saved ${createdCount + updatedCount} rows, ${failedMap.size} failed. Check highlighted rows.`
      );
    }

    setSaving(false);
  }, [canManage, dirtyRows, showBanner]);

  const handleDiscard = () => {
    if (dirtyRows.length === 0) return;
    if (!window.confirm(`Discard ${dirtyRows.length} unsaved row change${dirtyRows.length === 1 ? '' : 's'}?`)) {
      return;
    }
    setRows(originalRows);
    setSelectedRowIds(new Set());
    showBanner('info', 'Unsaved changes discarded.');
  };

  const handleImport = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setImporting(true);
    try {
      const response = await softwareAccountsAPI.importExcel(file);
      const result = response.data.result || {};
      showBanner(
        'success',
        `Imported ${result.total || 0} rows (${result.created || 0} created, ${result.updated || 0} updated).`
      );
      await loadData();
    } catch (error) {
      showBanner('error', apiError(error, 'Excel/CSV import failed'));
    } finally {
      setImporting(false);
      event.target.value = '';
    }
  };

  const handleExportCsv = () => {
    const headers = columns.map((c) => c.label.replace(/\s*\*$/, ''));
    const lines = [headers.map(csvEscape).join(',')];
    visibleRows.forEach((row) => {
      const cells = columns.map((col) => {
        if (col.key === 'allocatedTo') {
          return row.allocatedTo
            .map((id) => {
              const u = usersMap.get(id);
              return u ? u.name || u.fullName || u.email : '';
            })
            .filter(Boolean)
            .join(', ');
        }
        return getCellValue(row, col);
      });
      lines.push(cells.map(csvEscape).join(','));
    });

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `software-accounts-sheet-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleKeyDown = (event, rowIndex, colIndex) => {
    const colCount = columns.length;
    const rowCount = visibleRows.length;

    if (event.key === 'Tab') {
      event.preventDefault();
      let nextCol = colIndex + (event.shiftKey ? -1 : 1);
      let nextRow = rowIndex;
      if (nextCol >= colCount) {
        nextCol = 0;
        nextRow = Math.min(rowCount - 1, rowIndex + 1);
      } else if (nextCol < 0) {
        nextCol = colCount - 1;
        nextRow = Math.max(0, rowIndex - 1);
      }
      const targetRow = visibleRows[nextRow];
      if (targetRow && columns[nextCol]) focusCell(targetRow._rowId, columns[nextCol].key);
    } else if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      if (rowIndex + 1 < rowCount) {
        focusCell(visibleRows[rowIndex + 1]._rowId, columns[colIndex].key);
      } else if (canManage) {
        addRows(1);
      }
    } else if (event.key === 'ArrowDown') {
      if (event.target.tagName === 'SELECT') return;
      if (rowIndex + 1 < rowCount) {
        event.preventDefault();
        focusCell(visibleRows[rowIndex + 1]._rowId, columns[colIndex].key);
      }
    } else if (event.key === 'ArrowUp') {
      if (event.target.tagName === 'SELECT') return;
      if (rowIndex - 1 >= 0) {
        event.preventDefault();
        focusCell(visibleRows[rowIndex - 1]._rowId, columns[colIndex].key);
      }
    }
  };

  const handleCellPaste = (event, startRowIndex, startColIndex) => {
    if (!canManage) return;
    const text = event.clipboardData?.getData('text/plain');
    if (!text || (!text.includes('\t') && !text.includes('\n'))) return;

    event.preventDefault();
    const matrix = text
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .split('\n')
      .filter((line, idx, arr) => !(idx === arr.length - 1 && line === ''))
      .map((line) => line.split('\t'));

    if (!matrix.length) return;

    setRows((prev) => {
      const updated = [...prev];
      const visibleIds = visibleRows.map((r) => r._rowId);

      matrix.forEach((pastedCols, rOffset) => {
        const targetVisibleIdx = startRowIndex + rOffset;
        let targetRowId = visibleIds[targetVisibleIdx];
        let rowIdxInAll = updated.findIndex((r) => r._rowId === targetRowId);

        if (rowIdxInAll === -1) {
          const blank = createBlankRow(updated.length + 1);
          updated.push(blank);
          rowIdxInAll = updated.length - 1;
        }

        const nextRow = {
          ...updated[rowIdxInAll],
          customFields: { ...(updated[rowIdxInAll].customFields || {}) },
          _dirty: true,
          _error: '',
        };
        pastedCols.forEach((rawVal, cOffset) => {
          const col = columns[startColIndex + cOffset];
          if (!col || col.key === 'allocatedTo') return;
          const val = rawVal.trim();
          if (!col.builtIn) {
            nextRow.customFields[col.key] = val;
          } else if (col.key === 'status') {
            const lower = val.toLowerCase();
            if (STATUS_OPTIONS.includes(lower)) nextRow.status = lower;
          } else if (col.key === 'expiryDate') {
            nextRow.expiryDate = toDateInput(val) || nextRow.expiryDate;
          } else {
            nextRow[col.key] = val;
          }
        });
        updated[rowIdxInAll] = nextRow;
      });

      return updated;
    });

    showBanner('info', `Pasted ${matrix.length} row${matrix.length === 1 ? '' : 's'} from clipboard. Click Save Changes to persist.`);
  };

  const toggleSort = (key) => {
    setSortConfig((prev) => {
      if (prev.key !== key) return { key, direction: 'asc' };
      if (prev.direction === 'asc') return { key, direction: 'desc' };
      return { key: null, direction: 'asc' };
    });
  };

  const allVisibleSelected =
    visibleRows.length > 0 && visibleRows.every((r) => selectedRowIds.has(r._rowId));

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedRowIds(new Set());
    } else {
      setSelectedRowIds(new Set(visibleRows.map((r) => r._rowId)));
    }
  };

  const toggleSelectRow = (rowId) => {
    setSelectedRowIds((prev) => {
      const next = new Set(prev);
      if (next.has(rowId)) next.delete(rowId);
      else next.add(rowId);
      return next;
    });
  };

  // Formula bar & active row/column info
  const activeRowIndex = visibleRows.findIndex((r) => r._rowId === activeCell.rowId);
  const activeCol = columns.find((c) => c.key === activeCell.colKey) || null;
  const activeRow = activeRowIndex >= 0 ? visibleRows[activeRowIndex] : null;
  const activeCellRefLabel =
    activeCol && activeRowIndex >= 0 ? `${activeCol.letter}${activeRowIndex + 1}` : '—';
  const activeCellDisplayValue =
    activeRow && activeCol
      ? activeCol.key === 'allocatedTo'
        ? activeRow.allocatedTo
            .map((id) => usersMap.get(id)?.name || usersMap.get(id)?.fullName || '')
            .filter(Boolean)
            .join(', ')
        : getCellValue(activeRow, activeCol)
      : '';

  const rowIdsTargetForDelete =
    selectedRowIds.size > 0
      ? Array.from(selectedRowIds)
      : activeRow
      ? [activeRow._rowId]
      : [];

  return (
    <PageLayout
      title="Accounts & Logins Sheet"
      subtitle="Excel-style spreadsheet to create, edit, and delete software accounts in bulk"
      action={
        <div className="flex flex-wrap items-center gap-1.5">
          {canManage && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleImport}
                className="hidden"
              />
              <Button
                variant="secondary"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                disabled={importing}
              >
                <Upload className="h-3.5 w-3.5" />
                {importing ? 'Importing...' : 'Import'}
              </Button>
            </>
          )}
          <Button variant="secondary" size="sm" onClick={handleExportCsv}>
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </Button>
          {canManage && (
            <Button
              variant="primary"
              size="sm"
              onClick={handleSaveAll}
              disabled={saving || dirtyRows.length === 0}
            >
              <Save className="h-3.5 w-3.5" />
              {saving
                ? 'Saving...'
                : dirtyRows.length > 0
                ? `Save Changes (${dirtyRows.length})`
                : 'Saved'}
            </Button>
          )}
        </div>
      }
    >
      <div className="flex flex-col gap-2">
        {banner && (
          <div
            className={`flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-xs font-medium ${
              banner.type === 'error'
                ? 'border-danger-200 bg-danger-50 text-danger-800'
                : banner.type === 'success'
                ? 'border-success-200 bg-success-50 text-success-800'
                : 'border-info-200 bg-info-50 text-info-800'
            }`}
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{banner.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="opacity-70 hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Excel-style Toolbar */}
        <div className="rounded-xl border border-surface-border bg-white shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-surface-border px-3 py-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {canManage && (
                <>
                  <Button variant="primary" size="sm" onClick={() => addRows(1)}>
                    <Plus className="h-3.5 w-3.5" />
                    Add Row
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => addRows(5)}>
                    <Plus className="h-3.5 w-3.5" />
                    +5 Rows
                  </Button>
                  <Button variant="secondary" size="sm" onClick={handleAddColumn}>
                    <Columns className="h-3.5 w-3.5" />
                    + Column
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={duplicateSelected}
                    disabled={selectedRowIds.size === 0}
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Duplicate{selectedRowIds.size > 0 ? ` (${selectedRowIds.size})` : ''}
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => handleDeleteRows(rowIdsTargetForDelete)}
                    disabled={rowIdsTargetForDelete.length === 0 || deleting}
                    title={
                      selectedRowIds.size > 0
                        ? `Delete ${selectedRowIds.size} selected rows`
                        : activeRow
                        ? `Delete active row #${activeRowIndex + 1}`
                        : 'Select rows or click a cell to delete'
                    }
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {deleting
                      ? 'Deleting...'
                      : selectedRowIds.size > 0
                      ? `Delete Rows (${selectedRowIds.size})`
                      : 'Delete Row'}
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => handleDeleteColumn(activeCol)}
                    disabled={!activeCol || activeCol.required}
                    title={
                      !activeCol
                        ? 'Click a cell in a column to delete that column'
                        : activeCol.required
                        ? 'Account column is required'
                        : `Delete column "${activeCol.label}"`
                    }
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete Col{activeCol && !activeCol.required ? ` (${activeCol.letter})` : ''}
                  </Button>
                  {hiddenBuiltInKeys.length > 0 && (
                    <Button variant="ghost" size="sm" onClick={handleRestoreColumns}>
                      <RotateCcw className="h-3.5 w-3.5" />
                      Restore Cols ({hiddenBuiltInKeys.length})
                    </Button>
                  )}
                  {dirtyRows.length > 0 && (
                    <Button variant="ghost" size="sm" onClick={handleDiscard}>
                      <RotateCcw className="h-3.5 w-3.5" />
                      Discard
                    </Button>
                  )}
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[180px]">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-charcoal-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter sheet..."
                  className="h-8 w-full rounded-lg border border-surface-border bg-surface pl-8 pr-7 text-xs text-charcoal-900 outline-none focus:border-info-500 focus:bg-white"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-charcoal-400 hover:text-charcoal-600"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-8 rounded-lg border border-surface-border bg-surface px-2.5 text-xs text-charcoal-800 outline-none focus:border-info-500 focus:bg-white"
              >
                <option value="all">All Status</option>
                <option value="active">Active</option>
                <option value="cancelled">Cancelled</option>
                <option value="expired">Expired</option>
              </select>
            </div>
          </div>

          {/* Formula / Active Cell Bar */}
          <div className="flex items-center gap-2 border-b border-surface-border bg-surface/70 px-3 py-1.5 text-xs">
            <div className="flex h-6 w-14 shrink-0 items-center justify-center rounded border border-surface-border bg-white font-mono font-semibold text-charcoal-700">
              {activeCellRefLabel}
            </div>
            <span className="font-mono text-charcoal-400">fx</span>
            <input
              type="text"
              value={activeCellDisplayValue}
              disabled={!canManage || !activeRow || !activeCol || activeCol.key === 'allocatedTo'}
              onChange={(e) => {
                if (activeRow && activeCol && activeCol.key !== 'allocatedTo') {
                  updateCell(activeRow._rowId, activeCol, e.target.value);
                }
              }}
              placeholder={
                activeRow
                  ? 'Edit active cell value...'
                  : 'Click any cell to edit · Tab / Enter / Arrows to navigate · Paste directly from Excel'
              }
              className="h-6 flex-1 rounded border border-surface-border bg-white px-2 text-xs text-charcoal-900 outline-none focus:border-info-500 disabled:bg-surface disabled:text-charcoal-500"
            />
            <div className="hidden items-center gap-3 text-[11px] text-charcoal-500 md:flex">
              <span>
                Rows: <strong className="text-charcoal-800">{visibleRows.length}</strong>
              </span>
              <span>
                Cols: <strong className="text-charcoal-800">{columns.length}</strong>
              </span>
              {dirtyRows.length > 0 && (
                <span className="rounded bg-amber-100 px-1.5 py-0.5 font-medium text-amber-800">
                  {dirtyRows.length} unsaved
                </span>
              )}
            </div>
          </div>

          {/* Spreadsheet Grid */}
          {loading ? (
            <div className="flex h-72 items-center justify-center">
              <Spinner size="lg" />
            </div>
          ) : (
            <div className="relative max-h-[calc(100vh-270px)] min-h-[380px] overflow-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 z-20 select-none bg-charcoal-50 text-charcoal-700 shadow-[0_1px_0_0_rgba(0,0,0,0.08)]">
                  {/* Excel column letter row */}
                  <tr className="border-b border-surface-border bg-charcoal-100/70 text-[10px] font-semibold text-charcoal-500">
                    <th className="sticky left-0 z-30 w-10 border-r border-surface-border bg-charcoal-100 px-2 py-1 text-center">
                      #
                    </th>
                    <th className="sticky left-10 z-30 w-12 border-r border-surface-border bg-charcoal-100 px-1 py-1 text-center">
                      Row
                    </th>
                    {columns.map((col) => (
                      <th
                        key={col.key}
                        className="group/col border-r border-surface-border px-2 py-1 text-center font-mono"
                      >
                        <div className="flex items-center justify-center gap-1">
                          <span>{col.letter}</span>
                          {canManage && !col.required && (
                            <button
                              type="button"
                              onClick={() => handleDeleteColumn(col)}
                              title={`Delete column ${col.letter} (${col.label})`}
                              className="rounded p-0.5 text-charcoal-400 opacity-0 transition-opacity hover:bg-danger-100 hover:text-danger-600 group-hover/col:opacity-100"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </th>
                    ))}
                    {canManage && (
                      <th className="w-10 px-2 py-1 text-center">Act</th>
                    )}
                  </tr>

                  {/* Column label row */}
                  <tr className="border-b border-surface-border bg-charcoal-50">
                    <th className="sticky left-0 z-30 w-10 border-r border-surface-border bg-charcoal-50 px-2 py-2 text-center">
                      <input
                        type="checkbox"
                        checked={allVisibleSelected}
                        onChange={toggleSelectAll}
                        aria-label="Select all rows"
                        className="h-3.5 w-3.5 rounded border-charcoal-300 text-info-600"
                      />
                    </th>
                    <th className="sticky left-10 z-30 w-12 border-r border-surface-border bg-charcoal-50 px-1 py-2 text-center text-[11px] font-semibold text-charcoal-500">
                      #
                    </th>
                    {columns.map((col) => {
                      const isSorted = sortConfig.key === col.key;
                      return (
                        <th
                          key={col.key}
                          className={`group/hdr border-r border-surface-border px-2 py-2 font-semibold text-charcoal-800 ${col.width}`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <button
                              type="button"
                              onClick={() => toggleSort(col.key)}
                              className="flex min-w-0 flex-1 items-center gap-1 text-left hover:text-info-700"
                            >
                              <span className="truncate">{col.label}</span>
                              {isSorted ? (
                                sortConfig.direction === 'asc' ? (
                                  <ArrowUp className="h-3 w-3 shrink-0 text-info-600" />
                                ) : (
                                  <ArrowDown className="h-3 w-3 shrink-0 text-info-600" />
                                )
                              ) : (
                                <ArrowUpDown className="h-3 w-3 shrink-0 opacity-35" />
                              )}
                            </button>
                            {canManage && !col.required && (
                              <button
                                type="button"
                                onClick={() => handleDeleteColumn(col)}
                                title={`Delete column "${col.label}"`}
                                className="rounded p-0.5 text-charcoal-400 opacity-0 transition-opacity hover:bg-danger-50 hover:text-danger-600 group-hover/hdr:opacity-100"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        </th>
                      );
                    })}
                    {canManage && (
                      <th className="w-10 px-2 py-2 text-center text-[11px] font-semibold text-charcoal-500">
                        Del
                      </th>
                    )}
                  </tr>
                </thead>

                <tbody className="divide-y divide-surface-border bg-white">
                  {visibleRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={columns.length + (canManage ? 3 : 2)}
                        className="py-14 text-center text-charcoal-500"
                      >
                        <div className="flex flex-col items-center gap-2">
                          <FileSpreadsheet className="h-8 w-8 text-charcoal-300" />
                          <p className="text-sm font-medium text-charcoal-700">
                            No rows to display
                          </p>
                          <p className="text-xs text-charcoal-400">
                            {canManage
                              ? 'Click "Add Row" or "+5 Rows" to start entering accounts, or import an Excel/CSV file.'
                              : 'No matching software accounts found.'}
                          </p>
                          {canManage && (
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => addRows(1)}
                              className="mt-1"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              Add First Row
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ) : (
                    visibleRows.map((row, rowIndex) => {
                      const isSelected = selectedRowIds.has(row._rowId);
                      const rowBg = row._error
                        ? 'bg-danger-50/60'
                        : isSelected
                        ? 'bg-info-50/50'
                        : row._isNew
                        ? 'bg-emerald-50/35'
                        : row._dirty
                        ? 'bg-amber-50/40'
                        : 'hover:bg-surface/60';

                      return (
                        <tr key={row._rowId} className={`group ${rowBg}`}>
                          {/* Checkbox */}
                          <td className="sticky left-0 z-10 border-r border-surface-border bg-inherit px-2 py-0 text-center">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleSelectRow(row._rowId)}
                              aria-label={`Select row ${rowIndex + 1}`}
                              className="h-3.5 w-3.5 rounded border-charcoal-300 text-info-600"
                            />
                          </td>

                          {/* Row Number + State dot */}
                          <td
                            className="sticky left-10 z-10 border-r border-surface-border bg-charcoal-50/80 px-1 py-0 text-center font-mono text-[11px] text-charcoal-500"
                            title={
                              row._error
                                ? row._error
                                : row._isNew
                                ? 'New unsaved row'
                                : row._dirty
                                ? 'Modified (unsaved)'
                                : 'Saved'
                            }
                          >
                            <div className="flex items-center justify-center gap-1">
                              <span>{rowIndex + 1}</span>
                              {row._error ? (
                                <span className="h-1.5 w-1.5 rounded-full bg-danger-600" />
                              ) : row._isNew ? (
                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                              ) : row._dirty ? (
                                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                              ) : null}
                            </div>
                          </td>

                          {/* Data Cells */}
                          {columns.map((col, colIndex) => {
                            const isActive =
                              activeCell.rowId === row._rowId && activeCell.colKey === col.key;
                            const cellRing = isActive
                              ? 'ring-2 ring-inset ring-info-600 bg-white'
                              : '';

                            if (col.type === 'users') {
                              return (
                                <td
                                  key={col.key}
                                  className={`border-r border-surface-border p-0 align-middle ${cellRing}`}
                                >
                                  <AllocatedUsersCell
                                    selectedIds={row.allocatedTo}
                                    usersMap={usersMap}
                                    allUsers={allUsers}
                                    canManage={canManage}
                                    onChange={(nextIds) =>
                                      updateCell(row._rowId, col, nextIds)
                                    }
                                    onFocusCell={() =>
                                      setActiveCell({ rowId: row._rowId, colKey: col.key })
                                    }
                                  />
                                </td>
                              );
                            }

                            if (col.type === 'select') {
                              return (
                                <td
                                  key={col.key}
                                  className={`border-r border-surface-border p-0 align-middle ${cellRing}`}
                                >
                                  <select
                                    ref={(el) => {
                                      if (el) cellRefs.current.set(`${row._rowId}:${col.key}`, el);
                                      else cellRefs.current.delete(`${row._rowId}:${col.key}`);
                                    }}
                                    value={row.status}
                                    disabled={!canManage}
                                    onFocus={() =>
                                      setActiveCell({ rowId: row._rowId, colKey: col.key })
                                    }
                                    onChange={(e) =>
                                      updateCell(row._rowId, col, e.target.value)
                                    }
                                    onKeyDown={(e) => handleKeyDown(e, rowIndex, colIndex)}
                                    className={`h-[34px] w-full cursor-pointer border-0 bg-transparent px-2 text-xs font-medium capitalize outline-none disabled:cursor-default ${
                                      STATUS_STYLES[row.status] || ''
                                    }`}
                                  >
                                    {STATUS_OPTIONS.map((opt) => (
                                      <option key={opt} value={opt} className="bg-white text-charcoal-900">
                                        {opt}
                                      </option>
                                    ))}
                                  </select>
                                </td>
                              );
                            }

                            return (
                              <td
                                key={col.key}
                                className={`border-r border-surface-border p-0 align-middle ${cellRing}`}
                              >
                                <input
                                  ref={(el) => {
                                    if (el) cellRefs.current.set(`${row._rowId}:${col.key}`, el);
                                    else cellRefs.current.delete(`${row._rowId}:${col.key}`);
                                  }}
                                  type={col.type === 'date' ? 'date' : 'text'}
                                  value={getCellValue(row, col)}
                                  readOnly={!canManage}
                                  onFocus={() =>
                                    setActiveCell({ rowId: row._rowId, colKey: col.key })
                                  }
                                  onChange={(e) =>
                                    updateCell(row._rowId, col, e.target.value)
                                  }
                                  onKeyDown={(e) => handleKeyDown(e, rowIndex, colIndex)}
                                  onPaste={(e) => handleCellPaste(e, rowIndex, colIndex)}
                                  placeholder={
                                    col.key === 'accountName' && row._isNew
                                      ? 'Required...'
                                      : ''
                                  }
                                  className={`h-[34px] w-full bg-transparent px-2 text-xs text-charcoal-900 outline-none placeholder:text-charcoal-300 ${
                                    col.key === 'accountName' ? 'font-medium' : ''
                                  } ${
                                    row._error && col.key === 'accountName'
                                      ? 'placeholder:text-danger-500'
                                      : ''
                                  }`}
                                />
                              </td>
                            );
                          })}

                          {/* Quick Row Delete */}
                          {canManage && (
                            <td className="px-1 py-0 text-center">
                              <button
                                type="button"
                                onClick={() => handleDeleteRows([row._rowId])}
                                title="Delete row"
                                className="rounded p-1 text-charcoal-400 opacity-60 transition-opacity hover:bg-danger-50 hover:text-danger-600 group-hover:opacity-100"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* Bottom Sheet Status Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-surface-border bg-charcoal-50/70 px-3 py-1.5 text-[11px] text-charcoal-500">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1 font-medium text-charcoal-700">
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                Sheet1 · Software Logins
              </span>
              <span className="hidden sm:inline">
                Total: {rows.length} · Selected: {selectedRowIds.size}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-emerald-500" /> New
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-amber-500" /> Edited
              </span>
              <span className="hidden items-center gap-1 md:inline-flex">
                <Users className="h-3 w-3" /> Tip: Paste rows directly from Excel
              </span>
            </div>
          </div>
        </div>
      </div>
    </PageLayout>
  );
}

export default SoftwareAccountsSheetPage;
