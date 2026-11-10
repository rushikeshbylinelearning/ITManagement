const {
  ACCESSORY_TYPES,
  HARDWARE_ROLES,
  REPORT_COLUMNS,
  OPTIONAL_REPORT_COLUMNS,
} = require('../utils/workstationConstants');

const normalizeKey = (value) =>
  String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const sourceDetailsToObject = (sourceDetails) => {
  if (!sourceDetails) return {};
  const raw =
    sourceDetails instanceof Map
      ? Object.fromEntries(sourceDetails)
      : sourceDetails;
  return Object.fromEntries(
    Object.entries(raw).map(([key, value]) => [normalizeKey(key), value])
  );
};

const sourceValue = (details, ...keys) => {
  for (const key of keys) {
    const value = details[normalizeKey(key)];
    if (value !== undefined && value !== null && String(value).trim()) {
      return String(value).trim();
    }
  }
  return '';
};

const inferHardwareRole = (componentType = '', category = '', name = '') => {
  const haystack = `${componentType} ${category} ${name}`.toLowerCase();
  if (/(monitor|display|screen)/.test(haystack)) return 'monitor';
  if (/(keyboard|kb\b)/.test(haystack)) return 'keyboard';
  if (/\bmouse\b/.test(haystack)) return 'mouse';
  if (/(cpu|desktop|tower|cabinet|system unit)/.test(haystack)) return 'cpu';
  if (/\bups\b/.test(haystack)) return 'ups';
  if (/(headset|headphone)/.test(haystack)) return 'headset';
  return 'other';
};

const joinUnique = (values) =>
  [...new Set(values.filter((value) => value && String(value).trim()))].join(' | ');

const collectByRole = (system, role) => {
  const matches = (system.components || []).filter((component) => {
    if (component.status && !['active', undefined, null].includes(component.status)) {
      return false;
    }
    const asset = component.asset || {};
    return (
      inferHardwareRole(
        component.componentType || component.hardwareRole,
        asset.category,
        asset.name
      ) === role
    );
  });

  return {
    make: joinUnique(
      matches.map(
        (component) =>
          component.asset?.brand ||
          component.asset?.name ||
          component.componentType
      )
    ),
    serial: joinUnique(matches.map((component) => component.asset?.serialNumber)),
    names: joinUnique(matches.map((component) => component.asset?.name)),
  };
};

const sanitizeSoftware = (record, { includeSecretHint = true } = {}) => {
  if (!record) return null;
  const plain = record.toObject ? record.toObject() : { ...record };
  delete plain.licenceKeyHash;
  delete plain.licenceKey;
  delete plain.licenseKey;
  if (!includeSecretHint) {
    delete plain.licenceKeyLast4;
  }
  return plain;
};

const assertPositiveQuantity = (quantity) => {
  const parsed = Number(quantity);
  if (!Number.isInteger(parsed) || parsed < 1) {
    const error = new Error('Quantity must be a positive integer');
    error.statusCode = 400;
    throw error;
  }
  return parsed;
};

const assertAccessoryType = (accessoryType) => {
  const value = String(accessoryType || '').trim();
  if (!value) {
    const error = new Error('Accessory type is required');
    error.statusCode = 400;
    throw error;
  }
  return ACCESSORY_TYPES.includes(value) ? value : value;
};

const workstationQrPayload = (workstationId, baseURL) => {
  const origin = String(baseURL || '').replace(/\/$/, '');
  return `${origin}?id=${encodeURIComponent(workstationId)}&type=workstation`;
};

const parseWorkstationScan = (query) => {
  if (!query || typeof query !== 'string') return null;
  const trimmed = query.trim();

  try {
    const url = new URL(trimmed);
    const id = url.searchParams.get('id');
    const type = url.searchParams.get('type');
    if (id && type) {
      return { id: id.toUpperCase(), type: type.toLowerCase() };
    }
    const pathMatch = url.pathname.match(
      /\/workstations\/([A-Za-z0-9-]+)/i
    );
    if (pathMatch) {
      return { id: pathMatch[1].toUpperCase(), type: 'workstation' };
    }
  } catch {
    // not a URL
  }

  if (/^BYL-WS-\d+$/i.test(trimmed)) {
    return { id: trimmed.toUpperCase(), type: 'workstation' };
  }
  return null;
};

const accessoriesSummary = (accessories = []) =>
  accessories
    .filter((item) => !item.status || item.status === 'active')
    .map(
      (item) =>
        `${item.accessoryType || item.inventoryItem?.name || 'Accessory'} x${item.quantity || 1}`
    )
    .join('; ');

const softwareSummary = (installations = []) =>
  installations
    .map((item) =>
      [item.name, item.edition, item.version].filter(Boolean).join(' ')
    )
    .join('; ');

const buildAllocationReportRow = ({
  user,
  system,
  allocation,
  software = [],
}) => {
  const details = sourceDetailsToObject(system?.sourceDetails);
  const monitors = collectByRole(system || {}, 'monitor');
  const keyboards = collectByRole(system || {}, 'keyboard');
  const mice = collectByRole(system || {}, 'mouse');
  const cpu = collectByRole(system || {}, 'cpu');

  const row = {
    'Employee Code':
      user?.referenceCode ||
      user?.employeeId ||
      sourceValue(details, 'employee code', 'reference code') ||
      '',
    'Employee Name': user?.name || allocation?.allocatedToName || '',
    Role: user?.role || sourceValue(details, 'role', 'designation') || '',
    'Monitor make':
      monitors.make || sourceValue(details, 'monitor make', 'monitor brand'),
    'Monitor Serial No':
      monitors.serial ||
      sourceValue(details, 'monitor serial no', 'monitor serial number'),
    'Keyboard make':
      keyboards.make ||
      sourceValue(details, 'keyboard make', 'kb make', 'keyboard brand'),
    'KB Serial No':
      keyboards.serial ||
      sourceValue(
        details,
        'kb serial no',
        'keyboard serial no',
        'keyboard serial number'
      ),
    'Mouse make':
      mice.make || sourceValue(details, 'mouse make', 'mouse brand'),
    'Mouse Serial No':
      mice.serial ||
      sourceValue(details, 'mouse serial no', 'mouse serial number'),
    'CPU Box':
      cpu.names ||
      system?.name ||
      sourceValue(details, 'cpu box', 'cpu make', 'system name'),
    'CPU Serial No':
      cpu.serial ||
      system?.serialNumber ||
      sourceValue(details, 'cpu serial no', 'cpu serial number', 'serial number'),
    Processor:
      system?.specifications?.processor ||
      sourceValue(details, 'processor', 'cpu'),
    GPU: system?.specifications?.gpu || sourceValue(details, 'gpu', 'graphic card'),
    RAM: system?.specifications?.ram || sourceValue(details, 'ram', 'memory'),
    HDD:
      system?.specifications?.storage ||
      sourceValue(details, 'hdd', 'storage', 'hard disk', 'ssd'),
    'Workstation ID': system?.workstationId || '',
    'System ID': system?.systemId || '',
    'Allocation ID': allocation?.allocationId || '',
    'Allocation Date': allocation?.allocationDate
      ? new Date(allocation.allocationDate).toISOString().slice(0, 10)
      : '',
    Status: allocation?.status || system?.status || '',
    'Accessories Summary': accessoriesSummary(system?.accessories),
    'Software Summary': softwareSummary(software),
  };

  return row;
};

const reportFieldOrder = [...REPORT_COLUMNS, ...OPTIONAL_REPORT_COLUMNS];

module.exports = {
  ACCESSORY_TYPES,
  HARDWARE_ROLES,
  normalizeKey,
  sourceDetailsToObject,
  sourceValue,
  inferHardwareRole,
  joinUnique,
  collectByRole,
  sanitizeSoftware,
  assertPositiveQuantity,
  assertAccessoryType,
  workstationQrPayload,
  parseWorkstationScan,
  accessoriesSummary,
  softwareSummary,
  buildAllocationReportRow,
  reportFieldOrder,
};
