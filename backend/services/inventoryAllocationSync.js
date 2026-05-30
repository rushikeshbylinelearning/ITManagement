const Allocation = require('../models/Allocation');
const InventoryItem = require('../models/InventoryItem');

const ALLOCATION_SERIAL_FIELDS = [
  'monitorSerialNo',
  'monitorSerialNo2',
  'kbSerialNo',
  'mouseSerialNo',
  'upsSerialNo',
  'cpuSerialNo',
  'penTabSn',
  'headphoneSn',
  'laptopSerialNo',
];

const normalizeSerial = (sn) => String(sn || '').trim().toLowerCase();

const isValidSerial = (sn) => {
  const s = String(sn || '').trim();
  return s.length > 0 && s !== '0' && s.toLowerCase() !== 'n/a';
};

const getSerialNumbers = (doc) => {
  const serials = new Set();
  for (const field of ALLOCATION_SERIAL_FIELDS) {
    if (doc[field] && typeof doc[field] === 'string' && doc[field].trim()) {
      serials.add(doc[field].trim());
    }
  }
  return Array.from(serials);
};

/**
 * Serial numbers already committed on allocation records (optionally excluding one allocation while editing).
 */
async function buildSerialsInUseMap(excludeAllocationId = null) {
  const query = excludeAllocationId ? { _id: { $ne: excludeAllocationId } } : {};
  const allocations = await Allocation.find(query).select(ALLOCATION_SERIAL_FIELDS.join(' ')).lean();
  const serialToUser = new Map();

  for (const alloc of allocations) {
    for (const sn of getSerialNumbers(alloc)) {
      if (!isValidSerial(sn)) continue;
      serialToUser.set(normalizeSerial(sn), alloc.user);
    }
  }

  return serialToUser;
}

function isInventoryItemAvailable(item, serialsInUse, originalSerial = null) {
  if (!item || !isValidSerial(item.serialNumber)) return false;

  const norm = normalizeSerial(item.serialNumber);
  if (originalSerial && normalizeSerial(originalSerial) === norm) {
    return true;
  }

  if (serialsInUse.has(norm)) {
    return false;
  }

  return item.status === 'Unassigned';
}

/**
 * Align inventory status with allocation serials (fixes stale Unassigned rows still on employee allocations).
 */
async function reconcileInventoryFromAllocations() {
  const allocations = await Allocation.find().lean();
  const serialToUser = new Map();

  for (const alloc of allocations) {
    for (const sn of getSerialNumbers(alloc)) {
      if (!isValidSerial(sn)) continue;
      serialToUser.set(normalizeSerial(sn), alloc.user);
    }
  }

  const items = await InventoryItem.find({ serialNumber: { $exists: true, $ne: '' } }).lean();
  let markedAssigned = 0;
  let markedUnassigned = 0;

  for (const item of items) {
    if (!isValidSerial(item.serialNumber)) continue;
    const norm = normalizeSerial(item.serialNumber);
    const userId = serialToUser.get(norm);

    if (userId) {
      const needsUpdate = item.status !== 'Assigned' || String(item.assignedTo || '') !== String(userId);
      if (needsUpdate) {
        await InventoryItem.findByIdAndUpdate(item._id, {
          $set: { status: 'Assigned', assignedTo: userId },
        });
        markedAssigned += 1;
      }
    } else if (item.status === 'Assigned') {
      await InventoryItem.findByIdAndUpdate(item._id, {
        $set: { status: 'Unassigned' },
        $unset: { assignedTo: '' },
      });
      markedUnassigned += 1;
    }
  }

  return { markedAssigned, markedUnassigned, serialsInAllocations: serialToUser.size };
}

module.exports = {
  ALLOCATION_SERIAL_FIELDS,
  normalizeSerial,
  isValidSerial,
  getSerialNumbers,
  buildSerialsInUseMap,
  isInventoryItemAvailable,
  reconcileInventoryFromAllocations,
};
