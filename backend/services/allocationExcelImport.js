const XLSX = require('xlsx');
const User = require('../models/User');
const ITSystem = require('../models/ITSystem');
const InventoryItem = require('../models/InventoryItem');
const Allocation = require('../models/Allocation');
const inventoryAllocationSync = require('./inventoryAllocationSync');
const allocationSystemSync = require('./allocationSystemSync');
const systemIdService = require('./systemIdService');
const qrCodeService = require('./qrCodeService');
const { generateUniqueBylineEmail } = require('../utils/userEmail');

const IMPORT_PASSWORD = 'BYL@2026';

const normalizeHeader = (value) =>
  String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

const cleanCell = (value) =>
  value === undefined || value === null ? '' : String(value).trim();

const compactId = (value) =>
  cleanCell(value)
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase();

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const parseDate = (value) => {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
  if (!value) return undefined;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
};

const inferSystemType = (value) => {
  const type = String(value || '').toLowerCase();
  if (type.includes('laptop')) return 'laptop';
  if (type.includes('server') || type.includes('nas')) return 'server';
  if (type.includes('workstation')) return 'workstation';
  if (type.includes('mobile')) return 'mobile';
  if (type.includes('tablet') || type.includes('tab')) return 'tablet';
  if (type.includes('desktop') || type.includes('cpu') || type.includes('cabinet')) {
    return 'desktop';
  }
  return 'other';
};

const inferCondition = (value) => {
  const condition = String(value || '').toLowerCase();
  return ['excellent', 'good', 'fair', 'poor'].includes(condition) ? condition : 'good';
};

const readField = (row, aliases) => {
  for (const alias of aliases) {
    const value = row[normalizeHeader(alias)];
    if (value !== undefined && value !== null && cleanCell(value)) return cleanCell(value);
  }
  return '';
};

const hasAny = (headerSet, aliases) =>
  aliases.some((alias) => headerSet.has(normalizeHeader(alias)));

const isJunkIdentifier = (value) =>
  !value || /^(n\/?a|na|nil|none|null|-|0)$/i.test(value);

const isNumericDeviceId = (value) => /^\d+$/.test(cleanCell(value));

const splitIdentifiers = (value) =>
  cleanCell(value)
    .split(/\s*(?:&|,|;|\||\/)\s*/)
    .map((part) => part.replace(/\u00a0/g, ' ').trim())
    .filter((part) => !isJunkIdentifier(part));

const identifierCandidates = (value) => {
  const candidates = [];
  for (const part of splitIdentifiers(value)) {
    const compact = compactId(part);
    if (compact.length >= 4) candidates.push(compact);
    const tokens = part.match(/[A-Za-z0-9]{6,}/g) || [];
    for (const token of tokens) candidates.push(token.toUpperCase());
  }
  return [...new Set(candidates)];
};

const deviceKindFromText = (value) => {
  const text = String(value || '').toLowerCase();
  if (text.includes('monitor')) return 'monitor';
  if (text.includes('keyboard') || text.includes('kb')) return 'keyboard';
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
  if (text.includes('cpu') || text.includes('cabinet') || text.includes('laptop') || text.includes('desktop')) {
    return 'cpu';
  }
  if (text.includes('ups')) return 'ups';
  return 'other';
};

const formatDeviceKind = (kind) => {
  const labels = {
    monitor: 'Monitor',
    keyboard: 'Keyboard',
    mouse: 'Mouse',
    mobile: 'Mobile',
    cpu: 'CPU',
    ups: 'UPS',
    other: 'Device',
  };
  return labels[String(kind || '').toLowerCase()] || 'Device';
};

const describeMatchTarget = (target) => {
  const kindLabel = formatDeviceKind(target.kind);
  const parts = [];
  if (target.serial) parts.push(`serial "${target.serial}"`);
  if (target.deviceCode) parts.push(`device code "${target.deviceCode}"`);
  if (!parts.length) parts.push('no serial/device code');
  return { kindLabel, detail: parts.join(', ') };
};

const buildMatchError = (target, reason) => {
  const { kindLabel, detail } = describeMatchTarget(target);
  return {
    error: `${reason} for ${kindLabel} (${detail})`,
    device: kindLabel,
    serial: target.serial || '',
    deviceCode: target.deviceCode || '',
  };
};

const COMPONENT_FIELDS = [
  {
    kind: 'monitor',
    serialAliases: ['Monitor Serial No', 'Monitor Serial Number', 'Monitor SN'],
    deviceAliases: ['Monitor Device ID', 'Monitor Device Code'],
  },
  {
    kind: 'keyboard',
    serialAliases: ['KB Serial No', 'Keyboard Serial No', 'Keyboard Serial Number', 'KB SN'],
    deviceAliases: ['Keyboard Device ID', 'KB Device ID'],
  },
  {
    kind: 'mouse',
    serialAliases: ['Mouse Serial No', 'Mouse Serial Number', 'Mouse SN'],
    deviceAliases: ['Mouse Device ID'],
  },
  {
    kind: 'mobile',
    serialAliases: [
      'Mobile Serial No',
      'Mobile Serial Number',
      'Phone Serial No',
      'Phone Serial Number',
      'IMEI',
    ],
    deviceAliases: ['Mobile Device ID', 'Phone Device ID', 'Mobile Device Code'],
  },
  {
    kind: 'cpu',
    serialAliases: ['CPU Serial No', 'CPU Serial Number', 'CPU SN'],
    deviceAliases: ['CPU Device ID'],
  },
  {
    kind: 'ups',
    serialAliases: ['UPS Serial No', 'UPS Serial Number'],
    deviceAliases: ['UPS Device ID'],
  },
];

const classifySheet = (headerSet, sheetName) => {
  const name = String(sheetName || '').trim();
  if (/asset\s*allocat/i.test(name)) return 'asset-allocation';
  if (
    hasAny(headerSet, ['Employee Code', 'Employee Name']) &&
    hasAny(headerSet, [
      'Monitor Serial No',
      'KB Serial No',
      'Keyboard Serial No',
      'Mouse Serial No',
      'CPU Serial No',
      'Serial Number',
      'Serial No',
    ])
  ) {
    return 'asset-allocation';
  }
  if (
    hasAny(headerSet, ['Reference Code', 'Ref Code']) &&
    hasAny(headerSet, ['Item Code', 'Inventory Code', 'Device ID', 'Byline Device ID'])
  ) {
    return 'legacy';
  }
  if (
    hasAny(headerSet, ['Byline Device ID']) &&
    hasAny(headerSet, ['Serial No', 'Serial Number']) &&
    hasAny(headerSet, ['Device']) &&
    !hasAny(headerSet, ['Employee Code', 'Reference Code'])
  ) {
    return 'inventory';
  }
  return 'unknown';
};

const headerSetFromSheet = (worksheet) => {
  const rawRows = XLSX.utils.sheet_to_json(worksheet, { defval: null, range: 0 });
  const first = rawRows[0] || {};
  return new Set(Object.keys(first).map(normalizeHeader));
};

const pickSheet = (workbook) => {
  const classified = workbook.SheetNames.map((name) => ({
    name,
    type: classifySheet(headerSetFromSheet(workbook.Sheets[name]), name),
  }));
  return (
    classified.find((sheet) => sheet.type === 'asset-allocation') ||
    classified.find((sheet) => sheet.type === 'legacy') ||
    classified.find((sheet) => sheet.type !== 'inventory') ||
    classified[0]
  );
};

const emptyResult = (totalRows) => ({
  totalRows,
  usersCreated: 0,
  usersUpdated: 0,
  systemsCreated: 0,
  systemsUpdated: 0,
  itemsAssigned: 0,
  allocationsCreated: 0,
  allocationsReplaced: 0,
  skipped: [],
  errors: [],
});

const releaseAndDeleteAllocation = async (allocation, actorId, reason = 'Replaced by Excel import') => {
  if (!allocation) return false;

  if (['active', 'overdue'].includes(allocation.status)) {
    if (allocation.itemType === 'system') {
      await allocationSystemSync.unassignSystem(
        allocation.item,
        actorId,
        reason,
        'Released during allocation Excel replace import'
      );
    } else if (
      allocation.itemType === 'inventory' ||
      allocation.itemType === 'hr-inventory'
    ) {
      await inventoryAllocationSync.onAllocationReturned(allocation);
    }
  }

  await allocation.deleteOne();
  return true;
};

const clearUserActiveAllocations = async ({ userId, actorId, result, clearedUserIds }) => {
  const key = String(userId);
  if (clearedUserIds.has(key)) return;
  clearedUserIds.add(key);

  const activeAllocations = await Allocation.find({
    allocatedTo: userId,
    status: { $in: ['active', 'overdue'] },
  });

  for (const allocation of activeAllocations) {
    const removed = await releaseAndDeleteAllocation(
      allocation,
      actorId,
      'Replaced by Excel import for employee'
    );
    if (removed) result.allocationsReplaced += 1;
  }
};

const upsertImportedUser = async ({
  referenceCode,
  name,
  email,
  department,
  result,
  sourceRow,
}) => {
  const [userByReference, userByEmail] = await Promise.all([
    User.findOne({ referenceCode }),
    email ? User.findOne({ email }) : Promise.resolve(null),
  ]);

  if (
    userByReference &&
    userByEmail &&
    String(userByReference._id) !== String(userByEmail._id)
  ) {
    throw Object.assign(new Error('Reference Code and email belong to different existing users'), {
      skipResult: true,
    });
  }

  let user = userByReference || userByEmail;

  if (user) {
    if (user.referenceCode && user.referenceCode !== referenceCode) {
      throw Object.assign(
        new Error(`Email is already linked to Reference Code ${user.referenceCode}`),
        { skipResult: true }
      );
    }
    let changed = false;
    if (!user.referenceCode) {
      user.referenceCode = referenceCode;
      changed = true;
    }
    if (name && user.name !== name) {
      user.name = name;
      changed = true;
    }
    if (email && user.email !== email) {
      user.email = email;
      changed = true;
    }
    if (department && user.department !== department) {
      user.department = department;
      changed = true;
    }
    if (!user.employeeId) {
      user.employeeId = referenceCode;
      changed = true;
    }
    if (changed) {
      await user.save();
      result.usersUpdated += 1;
    }
    return user;
  }

  const generatedEmail = await generateUniqueBylineEmail(name, User);
  user = await User.create({
    name,
    email: email || generatedEmail,
    referenceCode,
    employeeId: referenceCode,
    department,
    password: IMPORT_PASSWORD,
    role: 'user',
    isActive: true,
    isVerified: true,
    ssoProvider: 'local',
  });
  result.usersCreated += 1;
  return user;
};

const extractAssetTargets = (values) => {
  const targets = [];

  for (const field of COMPONENT_FIELDS) {
    const serials = splitIdentifiers(readField(values, field.serialAliases));
    const codes = splitIdentifiers(readField(values, field.deviceAliases)).filter(
      (code) => !isNumericDeviceId(code)
    );

    if (!serials.length && !codes.length) continue;
    if (!serials.length) {
      targets.push({ kind: field.kind, serial: '', deviceCode: codes[0] || '' });
      continue;
    }

    serials.forEach((serial, index) => {
      targets.push({
        kind: field.kind,
        serial,
        deviceCode: codes[index] || codes[0] || '',
      });
    });
  }

  const genericSerials = splitIdentifiers(
    readField(values, ['Serial Number', 'Serial No', 'Asset Serial No'])
  );
  const genericCodes = splitIdentifiers(
    readField(values, ['Byline Device ID', 'Item Code', 'Inventory Code', 'Device Code'])
  ).filter((code) => !isNumericDeviceId(code));

  // Only treat generic inventory identifiers as targets when the row has no
  // component serials (monitor/keyboard/mouse/CPU). Do not treat Workstation
  // "Device ID" as an inventory item when component columns already exist —
  // that produced noisy "other serial/device code" failures.
  if (!targets.length) {
    const rowDeviceId = readField(values, ['Device ID', 'Workstation ID', 'System ID']);
    if (
      rowDeviceId &&
      !isNumericDeviceId(rowDeviceId) &&
      !genericCodes.some((code) => compactId(code) === compactId(rowDeviceId))
    ) {
      genericCodes.push(rowDeviceId);
    }
    const count = Math.max(genericSerials.length, genericCodes.length, 0);
    for (let index = 0; index < count; index += 1) {
      targets.push({
        kind: 'other',
        serial: genericSerials[index] || '',
        deviceCode: genericCodes[index] || genericCodes[0] || '',
      });
    }
  } else {
    for (const code of genericCodes) {
      if (!targets.some((target) => compactId(target.deviceCode) === compactId(code))) {
        targets.push({ kind: 'other', serial: '', deviceCode: code });
      }
    }
  }

  return targets.filter((target) => target.serial || target.deviceCode);
};

const scoreInventoryMatch = (item, target) => {
  const itemSerial = compactId(item.serialNumber);
  const itemCodes = [
    compactId(item.bylineDeviceId),
    compactId(item.deviceId),
    compactId(item.itemCode),
  ].filter(Boolean);
  const serialCandidates = identifierCandidates(target.serial);
  const codeCandidates = identifierCandidates(target.deviceCode);
  const itemKind = deviceKindFromText(`${item.deviceType || ''} ${item.category || ''} ${item.name || ''}`);
  const typeBonus = target.kind !== 'other' && itemKind === target.kind ? 40 : 0;
  const typePenalty = target.kind !== 'other' && itemKind !== 'other' && itemKind !== target.kind ? -80 : 0;

  let best = 0;
  for (const candidate of serialCandidates) {
    if (itemSerial && itemSerial === candidate) best = Math.max(best, 100 + typeBonus);
    else if (
      itemSerial &&
      candidate.length >= 8 &&
      itemSerial.length >= 8 &&
      (itemSerial.includes(candidate) || candidate.includes(itemSerial))
    ) {
      best = Math.max(best, 70 + typeBonus);
    }
  }
  for (const candidate of codeCandidates) {
    if (itemCodes.includes(candidate)) best = Math.max(best, 95 + typeBonus);
  }

  return best + typePenalty;
};

const matchInventoryItem = (inventoryItems, target, claimedIds) => {
  const scored = inventoryItems
    .filter((item) => !claimedIds.has(String(item._id)))
    .map((item) => ({ item, score: scoreInventoryMatch(item, target) }))
    .filter((entry) => entry.score >= 70)
    .sort((left, right) => right.score - left.score);

  if (!scored.length) {
    return buildMatchError(target, 'No inventory item matched');
  }

  const top = scored[0];
  const tied = scored.filter((entry) => entry.score === top.score);
  if (tied.length > 1) {
    return buildMatchError(target, 'Multiple inventory items matched');
  }
  return { item: top.item };
};

const buildExcelRowSnapshot = (values) => {
  const snapshot = {
    'Device ID': readField(values, ['Device ID', 'Workstation ID', 'System ID']),
    'Employee Code': readField(values, [
      'Employee Code',
      'Reference Code',
      'Ref Code',
      'Emp Code',
    ]),
    'Employee Name': readField(values, [
      'Employee Name',
      'User Name',
      'Full Name',
      'Name',
    ]),
    Role: readField(values, ['Role', 'Department', 'Dept']),
    Device: readField(values, ['Device', 'Device Type', 'System Type', 'Type']),
    'Monitor make': readField(values, ['Monitor make', 'Monitor Make', 'Monitor Brand']),
    'Monitor Serial No': readField(values, [
      'Monitor Serial No',
      'Monitor Serial Number',
      'Monitor SN',
    ]),
    'Keyboard make': readField(values, ['Keyboard make', 'Keyboard Make', 'KB Make']),
    'KB Serial No': readField(values, [
      'KB Serial No',
      'Keyboard Serial No',
      'Keyboard Serial Number',
    ]),
    'Mouse make': readField(values, ['Mouse make', 'Mouse Make']),
    'Mouse Serial No': readField(values, ['Mouse Serial No', 'Mouse Serial Number']),
    'Mobile make': readField(values, [
      'Mobile make',
      'Mobile Make',
      'Phone make',
      'Phone Make',
      'Mobile Brand',
    ]),
    'Mobile Serial No': readField(values, [
      'Mobile Serial No',
      'Mobile Serial Number',
      'Phone Serial No',
      'Phone Serial Number',
      'IMEI',
    ]),
    'CPU Box': readField(values, ['CPU Box', 'CPU Make', 'Cabinet']),
    'CPU Serial No': readField(values, ['CPU Serial No', 'CPU Serial Number']),
    Processor: readField(values, ['Processor', 'CPU']),
    GPU: readField(values, ['GPU', 'GPU ', 'Graphic Card', 'Graphics']),
    RAM: readField(values, ['RAM', 'RAM ', 'Memory']),
    HDD: readField(values, ['HDD', 'Storage', 'Hard Disk', 'SSD']),
  };

  return Object.fromEntries(
    Object.entries(snapshot).filter(([, value]) => value !== undefined && value !== null && String(value).trim())
  );
};

const createInventoryAllocation = async ({
  item,
  user,
  quantity,
  purpose,
  actorId,
  importKey,
  sourceName,
  sourceRow,
  importRowKey,
  componentKind,
  sourceDetails,
  result,
  replace = false,
}) => {
  const existingImport = await Allocation.findOne({ importKey });
  if (existingImport) {
    if (!replace) {
      result.skipped.push({
        row: sourceRow,
        referenceCode: user.referenceCode,
        item: item.itemCode || item.bylineDeviceId,
        message: 'This allocation was already imported',
      });
      return false;
    }
    const removed = await releaseAndDeleteAllocation(
      existingImport,
      actorId,
      'Replaced by Excel import (same import key)'
    );
    if (removed) result.allocationsReplaced += 1;
  }

  const activeAllocation = await Allocation.findOne({
    item: item._id,
    itemModel: 'InventoryItem',
    status: { $in: ['active', 'overdue'] },
  });
  if (activeAllocation) {
    if (!replace) {
      if (String(activeAllocation.allocatedTo) === String(user._id)) {
        result.skipped.push({
          row: sourceRow,
          referenceCode: user.referenceCode,
          item: item.itemCode || item.bylineDeviceId,
          message: 'Asset is already allocated to this user',
        });
        return false;
      }
      throw new Error(
        `Inventory item ${item.bylineDeviceId || item.itemCode || item.serialNumber} is already assigned`
      );
    }
    if (!existingImport || String(activeAllocation._id) !== String(existingImport._id)) {
      const removed = await releaseAndDeleteAllocation(
        activeAllocation,
        actorId,
        'Replaced by Excel import (asset reassigned)'
      );
      if (removed) result.allocationsReplaced += 1;
    }
  }

  const allocation = new Allocation({
    itemType: 'inventory',
    item: item._id,
    itemModel: 'InventoryItem',
    itemName: item.name,
    itemCode: item.bylineDeviceId || item.itemCode,
    allocatedTo: user._id,
    allocatedToName: user.name,
    quantity,
    purpose: purpose || 'Imported allocation',
    status: 'active',
    createdBy: actorId,
    importKey,
    importSource: sourceName,
    sourceRow,
    importRowKey,
    componentKind: componentKind || undefined,
    sourceDetails: sourceDetails && Object.keys(sourceDetails).length ? sourceDetails : undefined,
    notes: [
      item.serialNumber ? `Serial: ${item.serialNumber}` : '',
      item.bylineDeviceId || item.deviceId
        ? `Device: ${item.bylineDeviceId || item.deviceId}`
        : '',
      componentKind ? `Component: ${componentKind}` : '',
    ]
      .filter(Boolean)
      .join(' | '),
  });

  await allocation.save();
  try {
    await inventoryAllocationSync.onAllocationCreated(allocation);
  } catch (syncError) {
    await allocation.deleteOne();
    throw syncError;
  }
  result.allocationsCreated += 1;
  result.itemsAssigned += 1;
  return true;
};

const importAssetAllocationRows = async ({ rows, sourceName, actorId, result, replace = false }) => {
  const inventoryItems = await InventoryItem.find({
    isRetired: { $ne: true },
    isActive: { $ne: false },
  });
  const claimedIds = new Set();
  const clearedUserIds = new Set();

  for (const { sourceRow, values } of rows) {
    const referenceCode = readField(values, [
      'Employee Code',
      'Reference Code',
      'Ref Code',
      'Emp Code',
    ]).toUpperCase();
    const name = readField(values, [
      'Employee Name',
      'User Name',
      'Full Name',
      'Name',
    ]);
    const email = readField(values, ['Email', 'Email ID']).toLowerCase();
    const department = readField(values, ['Role', 'Department', 'Dept']);
    const purpose = readField(values, ['Purpose', 'Allocation Purpose']);
    const targets = extractAssetTargets(values);
    const sourceDetails = buildExcelRowSnapshot(values);
    const workstationDeviceId =
      sourceDetails['Device ID'] ||
      readField(values, ['Device ID', 'Workstation ID', 'System ID']);
    const importRowKey = `ROW:${sourceName}:${referenceCode}:${sourceRow}`;

    if (!referenceCode || !name) {
      result.errors.push({
        row: sourceRow,
        message: 'Employee Code and Employee Name are required',
      });
      continue;
    }
    if (!targets.length) {
      result.errors.push({
        row: sourceRow,
        referenceCode,
        message: 'No serial number or device code found for this employee',
      });
      continue;
    }

    let user;
    try {
      user = await upsertImportedUser({
        referenceCode,
        name,
        email,
        department,
        result,
        sourceRow,
      });
    } catch (error) {
      result.errors.push({
        row: sourceRow,
        referenceCode,
        message: error.message,
      });
      continue;
    }

    if (replace) {
      try {
        await clearUserActiveAllocations({
          userId: user._id,
          actorId,
          result,
          clearedUserIds,
        });
      } catch (error) {
        result.errors.push({
          row: sourceRow,
          referenceCode,
          message: `Failed to clear existing allocations: ${error.message}`,
        });
        continue;
      }
    }

    for (const target of targets) {
      try {
        const matched = matchInventoryItem(inventoryItems, target, claimedIds);
        if (matched.error) {
          result.errors.push({
            row: sourceRow,
            referenceCode,
            device: matched.device || formatDeviceKind(target.kind),
            serial: matched.serial || target.serial || '',
            deviceCode: matched.deviceCode || target.deviceCode || '',
            item: target.serial || target.deviceCode,
            message: matched.error,
          });
          continue;
        }

        const item = matched.item;
        claimedIds.add(String(item._id));
        const importKey = `ALLOC:${referenceCode}:${item._id}`;
        await createInventoryAllocation({
          item,
          user,
          quantity: 1,
          purpose,
          actorId,
          importKey,
          sourceName,
          sourceRow,
          importRowKey,
          componentKind: target.kind,
          sourceDetails: {
            ...sourceDetails,
            ...(workstationDeviceId ? { 'Device ID': workstationDeviceId } : {}),
            matchedComponentKind: target.kind,
            matchedSerial: item.serialNumber || target.serial || '',
            matchedDeviceCode: item.bylineDeviceId || item.deviceId || item.itemCode || '',
          },
          result,
          replace,
        });
      } catch (error) {
        result.errors.push({
          row: sourceRow,
          referenceCode,
          device: formatDeviceKind(target.kind),
          serial: target.serial || '',
          deviceCode: target.deviceCode || '',
          item: target.serial || target.deviceCode,
          message: `${formatDeviceKind(target.kind)} (${[
            target.serial ? `serial "${target.serial}"` : null,
            target.deviceCode ? `device code "${target.deviceCode}"` : null,
          ]
            .filter(Boolean)
            .join(', ') || 'no identifier'}): ${error.message}`,
        });
      }
    }
  }
};

const importLegacyRows = async ({ rows, sourceName, actorId, result, replace = false }) => {
  const firstRow = rows[0]?.values || {};
  const availableHeaders = new Set(Object.keys(firstRow));
  const requiredHeaders = [
    { label: 'Reference Code', aliases: ['Reference Code', 'Ref Code'] },
    { label: 'User Name', aliases: ['User Name', 'Full Name', 'Employee Name', 'Name'] },
    { label: 'Department', aliases: ['Department', 'Dept', 'Role'] },
  ];
  const missingHeaders = requiredHeaders
    .filter(({ aliases }) => !hasAny(availableHeaders, aliases))
    .map(({ label }) => label);
  if (!hasAny(availableHeaders, ['Item Code', 'Inventory Code', 'Device ID', 'Byline Device ID'])) {
    missingHeaders.push('Item Code or Device ID');
  }
  if (missingHeaders.length) {
    return {
      status: 400,
      body: { success: false, msg: `Missing required columns: ${missingHeaders.join(', ')}` },
    };
  }

  const inventoryItems = await InventoryItem.find({
    isRetired: { $ne: true },
    isActive: { $ne: false },
  });
  const clearedUserIds = new Set();

  for (const { sourceRow, values, sourceDetails } of rows) {
    const referenceCode = readField(values, ['Reference Code', 'Ref Code', 'Employee Code']).toUpperCase();
    const name = readField(values, ['User Name', 'Full Name', 'Employee Name', 'Name']);
    const email = readField(values, ['Email', 'Email ID']).toLowerCase();
    const department = readField(values, ['Department', 'Dept', 'Role']);
    const itemIdentifier = readField(values, [
      'Item Code',
      'Inventory Code',
      'Device ID',
      'Byline Device ID',
    ]);
    const serialNumber = readField(values, ['Serial Number', 'Serial No']);
    const quantity = Math.max(
      1,
      Number.parseInt(readField(values, ['Quantity', 'Qty']) || '1', 10) || 1
    );
    const purpose = readField(values, ['Purpose', 'Allocation Purpose']);

    if (!referenceCode || !name || (!itemIdentifier && !serialNumber)) {
      result.errors.push({
        row: sourceRow,
        message: 'Reference Code, User Name, and Item Code/Device ID or Serial Number are required',
      });
      continue;
    }

    try {
      const inventoryMatch = matchInventoryItem(
        inventoryItems,
        { kind: 'other', serial: serialNumber, deviceCode: itemIdentifier },
        new Set()
      );

      let user = await upsertImportedUser({
        referenceCode,
        name,
        email,
        department,
        result,
        sourceRow,
      });

      if (replace) {
        await clearUserActiveAllocations({
          userId: user._id,
          actorId,
          result,
          clearedUserIds,
        });
      }

      if (inventoryMatch.item) {
        const importKey = `ALLOC:${referenceCode}:${inventoryMatch.item._id}`;
        await createInventoryAllocation({
          item: inventoryMatch.item,
          user,
          quantity,
          purpose,
          actorId,
          importKey,
          sourceName,
          sourceRow,
          result,
          replace,
        });
        continue;
      }

      if (!itemIdentifier) {
        result.errors.push({
          row: sourceRow,
          referenceCode,
          device: inventoryMatch.device || 'Device',
          serial: inventoryMatch.serial || serialNumber || '',
          deviceCode: inventoryMatch.deviceCode || '',
          message:
            inventoryMatch.error ||
            `No inventory item matched for Device (${[
              serialNumber ? `serial "${serialNumber}"` : null,
              itemIdentifier ? `device code "${itemIdentifier}"` : null,
            ]
              .filter(Boolean)
              .join(', ') || 'no identifier'})`,
        });
        continue;
      }

      const identifierRegex = new RegExp(`^${escapeRegex(itemIdentifier)}$`, 'i');
      const systemImportKey = `SYSTEM:${itemIdentifier.toUpperCase()}`;
      let system = await ITSystem.findOne({
        $or: [
          { systemId: identifierRegex },
          { externalDeviceId: identifierRegex },
          { importKey: systemImportKey },
        ],
      });

      if (system) {
        const existingImportKey = `ALLOC:${referenceCode}:${system._id}`;
        const [existingImport, activeAllocation] = await Promise.all([
          Allocation.findOne({ importKey: existingImportKey }),
          Allocation.findOne({
            item: system._id,
            itemModel: 'ITSystem',
            status: { $in: ['active', 'overdue'] },
          }),
        ]);

        if (existingImport) {
          if (!replace) {
            result.skipped.push({
              row: sourceRow,
              referenceCode,
              item: itemIdentifier,
              message: 'This allocation was already imported',
            });
            continue;
          }
          const removed = await releaseAndDeleteAllocation(
            existingImport,
            actorId,
            'Replaced by Excel import (same import key)'
          );
          if (removed) result.allocationsReplaced += 1;
        }
        if ((activeAllocation || system.assignedTo) && !replace) {
          result.errors.push({
            row: sourceRow,
            referenceCode,
            item: itemIdentifier,
            message: 'IT System is already assigned',
          });
          continue;
        }
        if (
          replace &&
          activeAllocation &&
          (!existingImport || String(activeAllocation._id) !== String(existingImport._id))
        ) {
          const removed = await releaseAndDeleteAllocation(
            activeAllocation,
            actorId,
            'Replaced by Excel import (system reassigned)'
          );
          if (removed) result.allocationsReplaced += 1;
          system = (await ITSystem.findById(system._id)) || system;
        } else if (replace && system.assignedTo && !activeAllocation) {
          await allocationSystemSync.unassignSystem(
            system._id,
            actorId,
            'Replaced by Excel import (system reassigned)',
            'Released during allocation Excel replace import'
          );
          system = (await ITSystem.findById(system._id)) || system;
        } else if (replace && existingImport) {
          system = (await ITSystem.findById(system._id)) || system;
        }
      }

      const deviceType = readField(values, ['System Type', 'Device Type', 'Device', 'Type']);
      const manufacturer = readField(values, ['Manufacturer', 'Make', 'Brand']);
      const model = readField(values, ['Model']);
      const systemName =
        readField(values, ['System Name', 'Device Name', 'Item Name']) ||
        [manufacturer, model || deviceType].filter(Boolean).join(' ') ||
        `IT System ${itemIdentifier}`;
      const systemData = {
        name: systemName,
        externalDeviceId: itemIdentifier,
        serialNumber: serialNumber || undefined,
        manufacturer: manufacturer || undefined,
        model: model || undefined,
        description:
          readField(values, ['Description', 'System Description']) || `Imported from ${sourceName}`,
        type: inferSystemType(`${deviceType} ${systemName}`),
        department: department || undefined,
        location: readField(values, ['Location', 'Office', 'Branch']) || undefined,
        status: 'active',
        condition: inferCondition(readField(values, ['Condition'])),
        specifications: {
          processor: readField(values, ['Processor', 'CPU']) || undefined,
          ram: readField(values, ['RAM', 'Memory']) || undefined,
          storage: readField(values, ['Storage', 'Hard Disk', 'SSD']) || undefined,
          gpu: readField(values, ['GPU', 'Graphic Card', 'Graphics']) || undefined,
          os: readField(values, ['OS', 'Operating System']) || undefined,
          networkInterface: readField(values, ['Network Interface', 'Network']) || undefined,
        },
        hostname: readField(values, ['Hostname', 'Host Name']) || undefined,
        ipAddress: readField(values, ['IP Address', 'IP']) || undefined,
        macAddress: readField(values, ['MAC Address', 'MAC']) || undefined,
        vendor: readField(values, ['Vendor', 'Supplier']) || manufacturer || undefined,
        invoiceNumber: readField(values, ['Invoice', 'Invoice Number']) || undefined,
        invoiceDate: parseDate(readField(values, ['Invoice Date', 'Purchase Date'])),
        purchaseDate: parseDate(readField(values, ['Purchase Date', 'Invoice Date'])),
        warrantyYears: Number(readField(values, ['Warranty Years', 'Warranty Yrs'])) || undefined,
        warrantyExpiry: parseDate(readField(values, ['Warranty Expiry', 'Warranty Expiry Date'])),
        notes: readField(values, ['Notes', 'Remarks']) || undefined,
        sourceDetails,
        importKey: systemImportKey,
        importSource: sourceName,
        sourceRow,
      };

      if (system) {
        Object.assign(system, systemData);
        await system.save();
        result.systemsUpdated += 1;
      } else {
        system = new ITSystem({
          ...systemData,
          systemId: await systemIdService.generateSystemId(),
          createdBy: actorId,
        });
        await system.save();
        result.systemsCreated += 1;
      }

      if (!system.qrCode || !system.qrCodeData) {
        const qrData = await qrCodeService.generateSystemQRCode(system);
        system.qrCode = qrData.qrCode;
        system.qrCodeData = qrData.qrCodeData;
        await system.save();
      }

      // Re-read assignment state after any replace releases above
      if (replace && system._id) {
        system = (await ITSystem.findById(system._id)) || system;
      }

      const importKey = `ALLOC:${referenceCode}:${system._id}`;
      const existingImport = await Allocation.findOne({ importKey });
      if (existingImport) {
        if (!replace) {
          result.skipped.push({
            row: sourceRow,
            referenceCode,
            item: itemIdentifier,
            message: 'This allocation was already imported',
          });
          continue;
        }
        const removed = await releaseAndDeleteAllocation(
          existingImport,
          actorId,
          'Replaced by Excel import (same import key)'
        );
        if (removed) result.allocationsReplaced += 1;
      }

      const activeAllocation = await Allocation.findOne({
        item: system._id,
        itemModel: 'ITSystem',
        status: { $in: ['active', 'overdue'] },
      });
      if (activeAllocation || system.assignedTo) {
        if (!replace) {
          result.errors.push({
            row: sourceRow,
            referenceCode,
            item: itemIdentifier,
            message: 'IT System is already assigned',
          });
          continue;
        }
        if (activeAllocation) {
          const removed = await releaseAndDeleteAllocation(
            activeAllocation,
            actorId,
            'Replaced by Excel import (system reassigned)'
          );
          if (removed) result.allocationsReplaced += 1;
        } else if (system.assignedTo) {
          await allocationSystemSync.unassignSystem(
            system._id,
            actorId,
            'Replaced by Excel import (system reassigned)',
            'Released during allocation Excel replace import'
          );
        }
        system = (await ITSystem.findById(system._id)) || system;
      }

      const allocation = new Allocation({
        itemType: 'system',
        item: system._id,
        itemModel: 'ITSystem',
        itemName: system.name,
        itemCode: system.systemId,
        allocatedTo: user._id,
        allocatedToName: user.name,
        quantity,
        purpose: purpose || 'Imported allocation',
        status: 'active',
        createdBy: actorId,
        importKey,
        importSource: sourceName,
        sourceRow,
      });

      await allocation.save();
      try {
        await allocationSystemSync.assignSystem(
          system._id,
          user._id,
          actorId,
          'Imported allocation',
          `Imported from ${sourceName}, row ${sourceRow}`
        );
      } catch (syncError) {
        await allocation.deleteOne();
        throw syncError;
      }
      result.allocationsCreated += 1;
    } catch (error) {
      result.errors.push({
        row: sourceRow,
        referenceCode,
        item: itemIdentifier,
        message:
          error.code === 11000
            ? `Duplicate value for ${Object.keys(error.keyPattern || error.keyValue || {}).join(', ') || 'a unique field'}`
            : error.message,
      });
    }
  }

  return null;
};

const parseWorkbookRows = (worksheet) => {
  const rawRows = XLSX.utils.sheet_to_json(worksheet, { defval: null });
  return rawRows.map((rawRow, index) => ({
    sourceRow: index + 2,
    values: Object.fromEntries(
      Object.entries(rawRow).map(([header, value]) => [normalizeHeader(header), value])
    ),
    sourceDetails: Object.fromEntries(
      Object.entries(rawRow)
        .filter(([, value]) => cleanCell(value))
        .map(([header, value]) => [
          String(header).trim().replace(/[.$]/g, ' '),
          cleanCell(value),
        ])
    ),
  }));
};

async function importFromFile({ filePath, sourceName, actorId, replace = false }) {
  const workbook = XLSX.readFile(filePath, { cellDates: true });
  const selected = pickSheet(workbook);
  if (!selected) {
    return { status: 400, body: { success: false, msg: 'The Excel file has no worksheets' } };
  }

  const worksheet = workbook.Sheets[selected.name];
  const rows = parseWorkbookRows(worksheet);
  if (rows.length === 0) {
    return { status: 400, body: { success: false, msg: 'The Excel file has no data rows' } };
  }

  const format = selected.type === 'unknown' ? classifySheet(new Set(Object.keys(rows[0].values)), selected.name) : selected.type;
  if (format === 'inventory') {
    return {
      status: 400,
      body: {
        success: false,
        msg: 'This looks like an inventory sheet. Upload a workbook that includes an Asset Allocation sheet with Employee Code/Name and asset serial numbers or device codes.',
      },
    };
  }

  const result = emptyResult(rows.length);
  result.sheetName = selected.name;
  result.format = format === 'asset-allocation' ? 'asset-allocation' : 'legacy';
  result.replaceMode = Boolean(replace);

  if (format === 'asset-allocation') {
    await importAssetAllocationRows({ rows, sourceName, actorId, result, replace });
  } else {
    const headerError = await importLegacyRows({ rows, sourceName, actorId, result, replace });
    if (headerError) return headerError;
  }

  return {
    status: 200,
    body: {
      success: true,
      msg: replace
        ? `Replaced and imported ${result.allocationsCreated} allocations from ${selected.name}`
        : `Imported ${result.allocationsCreated} allocations from ${selected.name}`,
      result,
    },
  };
}

module.exports = {
  importFromFile,
  IMPORT_PASSWORD,
};
