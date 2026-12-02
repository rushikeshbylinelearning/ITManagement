const XLSX = require('xlsx');
const mongoose = require('mongoose');
const SoftwareAccount = require('../models/SoftwareAccount');
const User = require('../models/User');
const { AppError } = require('../utils/errorHandler');

/**
 * Software / service logins sheet.
 *
 * Expected columns (header matching is case- and punctuation-insensitive):
 *   Sr. NO | Account | Login ID | Password | Expiry | Subscription Type | Allocated to
 *
 * The Password column is deliberately NOT mapped. It is never read, stored or returned.
 */

const STATUSES = ['active', 'cancelled', 'expired'];
const UPDATABLE_FIELDS = [
  'accountName',
  'loginId',
  'subscriptionType',
  'expiryDate',
  'status',
  'notes',
  'allocatedTo',
];

const COLUMN_ALIASES = {
  srNo: ['Sr. NO', 'Sr No', 'Sr.No', 'S.No', 'Sno'],
  accountName: ['Account', 'Account Name', 'Service', 'Application'],
  loginId: ['Login ID', 'LoginID', 'Login', 'Username', 'User ID'],
  expiryDate: ['Expiry', 'Expiry Date', 'Expires', 'Expiration Date'],
  subscriptionType: ['Subscription Type', 'Subscription'],
  allocatedTo: ['Allocated to', 'Allocated To', 'Assigned To', 'Users'],
};

const normalizeHeader = (value) =>
  String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

const cleanCell = (value) =>
  value === undefined || value === null ? '' : String(value).trim();

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Accepts Excel dates (already Date objects) and text dates.
 * Text in dd/mm/yyyy (or dd-mm-yyyy / dd.mm.yyyy) is read day-first.
 */
const parseExpiry = (value) => {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? undefined : value;
  }
  const text = cleanCell(value);
  if (!text) return undefined;

  const dmy = text.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2}|\d{4})$/);
  if (dmy) {
    const year = dmy[3].length === 2 ? Number(`20${dmy[3]}`) : Number(dmy[3]);
    const date = new Date(Date.UTC(year, Number(dmy[2]) - 1, Number(dmy[1])));
    return Number.isNaN(date.getTime()) ? undefined : date;
  }

  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
};

const PLACEHOLDER_CELL = /^(n\/?a|na|none|nil|-)$/i;

const splitAllocatedTo = (value) => {
  const text = cleanCell(value);
  if (!text || PLACEHOLDER_CELL.test(text)) return [];
  return text
    .split(/\s*(?:,|;|\/|&|\band\b|\n)\s*/i)
    .map((part) => part.trim())
    .filter((part) => part && !PLACEHOLDER_CELL.test(part));
};

/**
 * "Asha Verma (EMP014)" -> { name: "Asha Verma", codes: ["EMP014"] }
 */
const extractHints = (token) => {
  const codes = [...token.matchAll(/\(([^)]+)\)/g)].map((match) => match[1].trim());
  const name = token.replace(/\([^)]*\)/g, '').trim();
  return { name, codes };
};

const findColumns = (headers) => {
  const byNormalized = new Map(headers.map((header) => [normalizeHeader(header), header]));
  const columns = {};
  for (const [field, aliases] of Object.entries(COLUMN_ALIASES)) {
    const hit = aliases.map(normalizeHeader).find((alias) => byNormalized.has(alias));
    columns[field] = hit ? byNormalized.get(hit) : null;
  }
  return columns;
};

const headersOf = (sheet) => {
  const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: null });
  return (rows[0] || []).map((header) => cleanCell(header)).filter(Boolean);
};

/**
 * Pure: turns a parsed workbook into normalised rows. No database access.
 */
const parseAccountWorkbook = (workbook) => {
  const sheetName = workbook.SheetNames.find(
    (name) => findColumns(headersOf(workbook.Sheets[name])).accountName
  );
  if (!sheetName) {
    throw new AppError(
      'No sheet with an Account column was found. Expected: Sr. NO, Account, Login ID, Expiry, Subscription Type, Allocated to',
      400
    );
  }

  const sheet = workbook.Sheets[sheetName];
  const headers = headersOf(sheet);
  const columns = findColumns(headers);
  const raw = XLSX.utils.sheet_to_json(sheet, { defval: null });

  const warnings = [];
  for (const field of ['srNo', 'loginId', 'expiryDate', 'subscriptionType', 'allocatedTo']) {
    if (!columns[field]) warnings.push(`Column for "${field}" was not found; those values will be left blank`);
  }

  const rows = raw
    .map((row, index) => {
      const get = (field) => (columns[field] ? row[columns[field]] : null);
      const expiryCell = get('expiryDate');
      return {
        sourceRow: index + 2,
        srNo: cleanCell(get('srNo')),
        accountName: cleanCell(get('accountName')),
        loginId: cleanCell(get('loginId')),
        subscriptionType: cleanCell(get('subscriptionType')),
        expiryDate: parseExpiry(expiryCell),
        expiryText: expiryCell instanceof Date ? '' : cleanCell(expiryCell),
        allocatedTokens: splitAllocatedTo(get('allocatedTo')),
      };
    })
    .filter((row) => row.srNo || row.accountName || row.loginId || row.allocatedTokens.length);

  rows.forEach((row) => {
    if (row.expiryText && !row.expiryDate) {
      warnings.push(`Row ${row.sourceRow}: expiry "${row.expiryText}" could not be read and was left blank`);
    }
  });

  return { sheetName, rows, warnings };
};

/** Stable key so the same sheet can be re-imported without duplicates. */
const buildImportKey = (row) =>
  row.srNo
    ? `SR:${row.srNo}`
    : `KEY:${row.accountName.toLowerCase()}|${row.loginId.toLowerCase()}`;

/**
 * Index users by every identifier staff are likely to type in the sheet:
 * email, referenceCode, employeeId and name. Each key maps to a set of user ids.
 */
const buildUserIndex = (users) => {
  const index = new Map();
  const add = (key, id) => {
    const normalized = cleanCell(key).toLowerCase();
    if (!normalized) return;
    if (!index.has(normalized)) index.set(normalized, new Set());
    index.get(normalized).add(String(id));
  };
  for (const user of users) {
    add(user.email, user._id);
    add(user.referenceCode, user._id);
    add(user.employeeId, user._id);
    add(user.name, user._id);
  }
  return index;
};

/**
 * Returns { id } when exactly one user matches, { ambiguous: true } when several do,
 * or { id: null } when nobody matches.
 */
const resolveAllocatedTo = (token, index) => {
  const { name, codes } = extractHints(token);
  const keys = [...codes, name, token]
    .map((key) => cleanCell(key).toLowerCase())
    .filter(Boolean);

  for (const key of keys) {
    const ids = index.get(key);
    if (ids && ids.size === 1) return { id: [...ids][0] };
    if (ids && ids.size > 1) return { id: null, ambiguous: true };
  }
  return { id: null };
};

const importFromFile = async ({ filePath, sourceName, actorId }) => {
  const workbook = XLSX.readFile(filePath, { cellDates: true });
  const { sheetName, rows, warnings } = parseAccountWorkbook(workbook);

  if (rows.length === 0) {
    throw new AppError('The sheet has no data rows', 400);
  }

  const users = await User.find({}).select('name email referenceCode employeeId').lean();
  const index = buildUserIndex(users);

  const result = {
    sheetName,
    sourceName,
    total: rows.length,
    created: 0,
    updated: 0,
    skipped: [],
    unmatched: [],
    warnings,
  };

  for (const row of rows) {
    if (!row.accountName) {
      result.skipped.push({ row: row.sourceRow, reason: 'Account name is empty' });
      continue;
    }

    const allocatedTo = [];
    for (const token of row.allocatedTokens) {
      const match = resolveAllocatedTo(token, index);
      if (match.id) {
        if (!allocatedTo.includes(match.id)) allocatedTo.push(match.id);
      } else {
        result.unmatched.push({
          row: row.sourceRow,
          account: row.accountName,
          name: token,
          reason: match.ambiguous
            ? 'More than one user matches this name. Add the email or employee code in brackets.'
            : 'No user matches this name, email or employee code',
        });
      }
    }

    const $set = {
      srNo: row.srNo || undefined,
      accountName: row.accountName,
      loginId: row.loginId,
      subscriptionType: row.subscriptionType || undefined,
      importSource: sourceName,
    };
    if (row.expiryDate) $set.expiryDate = row.expiryDate;
    // Only overwrite allocations when the sheet names someone. Blank cells keep
    // allocations made in the app.
    if (row.allocatedTokens.length) $set.allocatedTo = allocatedTo;
    // Blank cells should not wipe values that were set before.
    Object.keys($set).forEach((key) => {
      if ($set[key] === undefined) delete $set[key];
    });

    const { lastErrorObject } = await SoftwareAccount.findOneAndUpdate(
      { importKey: buildImportKey(row) },
      { $set, $setOnInsert: { createdBy: actorId } },
      { upsert: true, new: true, rawResult: true, runValidators: true }
    );

    if (lastErrorObject?.updatedExisting) result.updated += 1;
    else result.created += 1;
  }

  return result;
};

const listAccounts = async ({ search, page = 1, limit = 25 }) => {
  const query = {};
  if (search) {
    const rx = { $regex: escapeRegex(String(search)), $options: 'i' };
    query.$or = [{ accountName: rx }, { loginId: rx }, { subscriptionType: rx }];
  }
  const [accounts, total] = await Promise.all([
    SoftwareAccount.find(query)
      .populate('allocatedTo', 'name email referenceCode department')
      .sort({ accountName: 1, loginId: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    SoftwareAccount.countDocuments(query),
  ]);
  return { accounts, total };
};

const createAccount = async (payload, actorId) => {
  const accountName = cleanCell(payload.accountName);
  if (!accountName) throw new AppError('Account name is required', 400);

  const status = payload.status || 'active';
  if (!STATUSES.includes(status)) {
    throw new AppError(`Status must be one of: ${STATUSES.join(', ')}`, 400);
  }

  let allocatedIds = [];
  if (Array.isArray(payload.allocatedTo) && payload.allocatedTo.length) {
    allocatedIds = [...new Set(payload.allocatedTo.map(String))];
    if (allocatedIds.some((value) => !mongoose.isValidObjectId(value))) {
      throw new AppError('Invalid user id in allocation list', 400);
    }
    const found = await User.countDocuments({ _id: { $in: allocatedIds } });
    if (found !== allocatedIds.length) {
      throw new AppError('One or more selected users were not found', 400);
    }
  }

  const doc = await SoftwareAccount.create({
    srNo: cleanCell(payload.srNo) || undefined,
    accountName,
    loginId: cleanCell(payload.loginId),
    subscriptionType: cleanCell(payload.subscriptionType) || undefined,
    expiryDate: payload.expiryDate ? parseExpiry(payload.expiryDate) || payload.expiryDate : undefined,
    status,
    notes: cleanCell(payload.notes) || undefined,
    allocatedTo: allocatedIds,
    createdBy: actorId,
    updatedBy: actorId,
  });

  return SoftwareAccount.findById(doc._id)
    .populate('allocatedTo', 'name email referenceCode department')
    .lean();
};

const updateAccount = async (id, payload, actorId) => {
  const account = await SoftwareAccount.findById(id);
  if (!account) throw new AppError('Login record not found', 404);

  for (const field of UPDATABLE_FIELDS) {
    if (payload[field] === undefined) continue;
    if (field === 'status' && !STATUSES.includes(payload.status)) {
      throw new AppError(`Status must be one of: ${STATUSES.join(', ')}`, 400);
    }
    if (field === 'allocatedTo') {
      const ids = Array.isArray(payload.allocatedTo) ? [...new Set(payload.allocatedTo)] : [];
      if (ids.some((value) => !mongoose.isValidObjectId(value))) {
        throw new AppError('Invalid user id in allocation list', 400);
      }
      const found = ids.length
        ? await User.countDocuments({ _id: { $in: ids } })
        : 0;
      if (found !== ids.length) throw new AppError('One or more selected users were not found', 400);
      account.allocatedTo = ids;
      continue;
    }
    account[field] = payload[field] === '' ? undefined : payload[field];
  }

  account.updatedBy = actorId;
  await account.save();
  return SoftwareAccount.findById(account._id)
    .populate('allocatedTo', 'name email referenceCode department')
    .lean();
};

const deleteAccount = async (id) => {
  const account = await SoftwareAccount.findById(id);
  if (!account) throw new AppError('Login record not found', 404);
  await account.deleteOne();
  return account;
};

module.exports = {
  // Pure helpers (exported for tests)
  parseAccountWorkbook,
  parseExpiry,
  splitAllocatedTo,
  buildUserIndex,
  resolveAllocatedTo,
  buildImportKey,
  // Service operations
  importFromFile,
  listAccounts,
  createAccount,
  updateAccount,
  deleteAccount,
  STATUSES,
};
