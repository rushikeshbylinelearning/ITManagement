function val(...sources) {
  for (const s of sources) {
    if (s === undefined || s === null) continue;
    const t = String(s).trim();
    if (t) return t;
  }
  return null;
}

function row(label, ...sources) {
  const value = val(...sources);
  return value ? { label, value } : null;
}

function buildEquipmentSections(system) {
  if (!system) return { person: [], systemUnit: [], peripherals: [], other: [] };

  const specs = system.specifications || {};
  const periph = system.peripherals || {};
  const alloc = system.allocation && typeof system.allocation === 'object' ? system.allocation : {};
  const user = system.assignedTo;

  const person = [
    row('Name', user?.name, alloc.employeeName),
    row('Employee ID', user?.employeeId, alloc.employeeId),
    row('Email', user?.email),
    row('Role', alloc.role),
    row('Seat', system.seatNo, alloc.seatNo, user?.seatNumber),
    row('Department', system.department),
    row('Location', system.location),
    row('Domain', user?.domain),
    system.assignmentStartDate
      ? {
          label: 'Assigned since',
          value: new Date(system.assignmentStartDate).toLocaleDateString(),
        }
      : null,
  ].filter(Boolean);

  const systemUnit = [
    row('Asset type', system.assetType),
    row('Serial number', system.primarySerialNumber, alloc.cpuSerialNo, alloc.laptopSerialNo),
    row('CPU / System box', specs.cpuBox, alloc.cpuBox),
    row('Laptop', alloc.laptopMake, periph.laptopMake),
    row('Laptop S/N', alloc.laptopSerialNo, periph.laptopSerialNo),
    row('Processor', specs.processor, alloc.processor),
    row('RAM', specs.ram, alloc.ram),
    row('Storage', specs.storage, alloc.hdd),
    row('GPU', specs.gpu, alloc.gpu),
  ].filter(Boolean);

  const peripherals = [
    row('Monitor', periph.monitorMake, alloc.monitorMake),
    row('Monitor S/N', periph.monitorSerialNo, alloc.monitorSerialNo),
    row('Monitor 2', periph.monitorMake2, alloc.monitorMake2),
    row('Monitor 2 S/N', periph.monitorSerialNo2, alloc.monitorSerialNo2),
    row('Keyboard', periph.keyboardMake, alloc.keyboardMake),
    row('Keyboard S/N', periph.kbSerialNo, alloc.kbSerialNo),
    row('Mouse', periph.mouseMake, alloc.mouseMake),
    row('Mouse S/N', periph.mouseSerialNo, alloc.mouseSerialNo),
    row('UPS', periph.upsMake, alloc.upsMake),
    row('UPS S/N', periph.upsSerialNo, alloc.upsSerialNo),
  ].filter(Boolean);

  const other = [
    row('Pen tablet', periph.penTabMake, alloc.penTabMake),
    row('Pen tablet S/N', periph.penTabSn, alloc.penTabSn),
    row('Headphones', periph.headphoneMake, alloc.headphoneMake),
    row('Headphones S/N', periph.headphoneSn, alloc.headphoneSn),
    row('Remarks', system.remark, alloc.remark),
  ].filter(Boolean);

  return { person, systemUnit, peripherals, other };
}

function buildWarrantyState(system) {
  if (!system.warrantyExpiry) return 'unknown';
  const now = new Date();
  const expiry = new Date(system.warrantyExpiry);
  if (expiry < now) return 'expired';
  const daysLeft = (expiry - now) / (1000 * 60 * 60 * 24);
  if (daysLeft <= 90) return 'expiring_soon';
  return 'active';
}

function formatWarrantyDate(warrantyExpiry) {
  if (!warrantyExpiry) return null;
  return new Date(warrantyExpiry).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function formatLocationSeat(location, seatNo) {
  const parts = [location, seatNo].filter(Boolean);
  return parts.length ? parts.join(' · ') : null;
}

/**
 * Parse raw QR / barcode text into lookup hint.
 */
function parseScanPayload(raw) {
  const text = String(raw || '').trim();
  if (!text) return null;

  if (/^[a-f0-9]{24}$/i.test(text)) {
    return { kind: 'id', value: text };
  }

  const patterns = [
    /\/systems\/([a-f0-9]{24})/i,
    /\/asset\/([a-f0-9]{24})/i,
    /[?&]id=([a-f0-9]{24})/i,
    /\/api\/scanner\/systems\/([a-f0-9]{24})/i,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m) return { kind: 'id', value: m[1] };
  }

  const codeFromPath = text.match(/\/by-code\/([^/?#]+)/i);
  if (codeFromPath) {
    return { kind: 'code', value: decodeURIComponent(codeFromPath[1]) };
  }

  return { kind: 'code', value: text };
}

function buildScannerPayload(system, options = {}) {
  const { timeline = [] } = options;
  const warrantyState = buildWarrantyState(system);
  const sections = buildEquipmentSections(system);
  const specs = system.specifications || {};

  return {
    id: String(system._id),
    systemId: system.systemId,
    assetType: system.assetType,
    status: system.status,
    primarySerialNumber: system.primarySerialNumber,
    department: system.department,
    location: system.location,
    seatNo: system.seatNo,
    locationSeat: formatLocationSeat(system.location, system.seatNo),
    purchaseDate: system.purchaseDate,
    warrantyExpiry: system.warrantyExpiry,
    warrantyDate: formatWarrantyDate(system.warrantyExpiry),
    warrantyState,
    isWarrantyRegistered: system.isWarrantyRegistered,
    remark: system.remark,
    assignmentStartDate: system.assignmentStartDate,
    specifications: specs,
    peripherals: system.peripherals || {},
    assignedTo: system.assignedTo
      ? {
          name: system.assignedTo.name,
          email: system.assignedTo.email,
          employeeId: system.assignedTo.employeeId,
          seatNumber: system.assignedTo.seatNumber,
          domain: system.assignedTo.domain,
        }
      : null,
    allocation: system.allocation
      ? {
          employeeName: system.allocation.employeeName,
          employeeId: system.allocation.employeeId,
          role: system.allocation.role,
          seatNo: system.allocation.seatNo,
        }
      : null,
    sections,
    specsSummary: {
      assetType: system.assetType,
      status: system.status,
      processor: specs.processor,
      ram: specs.ram,
      storage: specs.storage,
      gpu: specs.gpu,
      cpuBox: specs.cpuBox,
      serialNumber: system.primarySerialNumber,
      warranty: formatWarrantyDate(system.warrantyExpiry) || 'Not set',
      locationSeat: formatLocationSeat(system.location, system.seatNo),
    },
    timeline: timeline.map((e) => ({
      id: e._id,
      eventType: e.eventType,
      title: e.title,
      description: e.description,
      createdAt: e.createdAt,
    })),
    scannedAt: new Date().toISOString(),
  };
}

module.exports = {
  parseScanPayload,
  buildScannerPayload,
  buildWarrantyState,
};
