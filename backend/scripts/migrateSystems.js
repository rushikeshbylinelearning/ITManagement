require('dotenv').config();
const mongoose = require('mongoose');
const Allocation = require('../models/Allocation');
const ITSystem = require('../models/ITSystem');
const InventoryItem = require('../models/InventoryItem');
const User = require('../models/User');
const { getNextSystemId, parseSystemNumber, syncCounterFromExisting } = require('../services/systemIdService');
const { generateQrForSystem } = require('../services/qrCodeService');
const systemAudit = require('../services/systemAuditService');
const { collectTrackedSerials, serialIsTracked } = require('../services/systemSerialRegistry');

const INVENTORY_SYSTEM_TYPES = ['CPU', 'Laptop'];
const INV_STATUS_TO_SYSTEM = {
  Unassigned: 'Available',
  Assigned: 'Assigned',
  'In-Repair': 'Repair',
  Retired: 'Retired',
};

function allocationToSystemPayload(allocation) {
  const hasLaptop = allocation.laptopSerialNo && allocation.laptopSerialNo.trim();
  const cpuSn = allocation.cpuSerialNo || allocation.cpuBox;
  const primarySerial = hasLaptop
    ? allocation.laptopSerialNo.trim()
    : (cpuSn || '').trim() || `ALLOC-${allocation.employeeId}`;

  return {
    assetType: hasLaptop ? 'Laptop' : 'Workstation',
    status: 'Assigned',
    primarySerialNumber: primarySerial,
    specifications: {
      cpuBox: allocation.cpuBox || '',
      processor: allocation.processor || '',
      gpu: allocation.gpu || '',
      ram: allocation.ram || '',
      storage: allocation.hdd || '',
    },
    peripherals: {
      monitorMake: allocation.monitorMake,
      monitorSerialNo: allocation.monitorSerialNo,
      monitorMake2: allocation.monitorMake2,
      monitorSerialNo2: allocation.monitorSerialNo2,
      keyboardMake: allocation.keyboardMake,
      kbSerialNo: allocation.kbSerialNo,
      mouseMake: allocation.mouseMake,
      mouseSerialNo: allocation.mouseSerialNo,
      upsMake: allocation.upsMake,
      upsSerialNo: allocation.upsSerialNo,
      penTabMake: allocation.penTabMake,
      penTabSn: allocation.penTabSn,
      headphoneMake: allocation.headphoneMake,
      headphoneSn: allocation.headphoneSn,
      laptopMake: allocation.laptopMake,
      laptopSerialNo: allocation.laptopSerialNo,
    },
    assignedTo: allocation.user,
    assignmentStartDate: allocation.createdAt || new Date(),
    department: allocation.role || '',
    location: '',
    seatNo: allocation.seatNo || '',
    remark: allocation.remark || '',
    allocation: allocation._id,
  };
}

function inventoryToSystemPayload(item) {
  const isLaptop = item.componentType === 'Laptop';
  const specs = item.specifications || {};

  return {
    assetType: isLaptop ? 'Laptop' : 'Desktop',
    status: INV_STATUS_TO_SYSTEM[item.status] || 'Available',
    primarySerialNumber: item.serialNumber,
    specifications: {
      cpuBox: isLaptop ? '' : `${item.brand || ''} ${item.model || ''}`.trim(),
      processor: specs.processor || '',
      gpu: specs.graphicCard || '',
      ram: specs.ram || '',
      storage: specs.storage || '',
    },
    assignedTo: item.assignedTo || null,
    assignmentStartDate: item.status === 'Assigned' ? item.updatedAt : null,
    purchaseDate: item.purchaseDate,
    warrantyExpiry: item.warrantyExpiry,
    isWarrantyRegistered: item.isWarrantyRegistered,
    remark: `Migrated from IT Inventory (${item.componentType})`,
    inventoryItem: item._id,
  };
}

async function createSystemFromPayload(payload, reqStub, auditMeta) {
  const systemId = await getNextSystemId();
  const system = new ITSystem({
    ...payload,
    systemId,
    createdBy: reqStub.user?._id || null,
  });

  const qr = await generateQrForSystem(system);
  system.qrCode = {
    filePath: qr.filePath,
    detailUrl: qr.detailUrl,
    generatedAt: qr.generatedAt,
  };
  await system.save();

  await systemAudit.logSystemCreated(system, reqStub, auditMeta);

  if (system.assignedTo) {
    const user = await User.findById(system.assignedTo);
    await systemAudit.logAssignmentChange(system, reqStub, {
      newUser: user,
      action: 'assign',
    });
  }

  return system;
}

async function migrateFromAllocations(reqStub) {
  const allocations = await Allocation.find().populate('user', 'name employeeId');
  const existingByAllocation = await ITSystem.find({ allocation: { $ne: null } }).select('allocation');
  const linkedAllocationIds = new Set(existingByAllocation.map((s) => String(s.allocation)));

  let created = 0;
  let skipped = 0;

  for (const allocation of allocations) {
    if (linkedAllocationIds.has(String(allocation._id))) {
      skipped += 1;
      continue;
    }

    const payload = allocationToSystemPayload(allocation);
    const system = await createSystemFromPayload(payload, reqStub, {
      migratedFrom: 'allocation',
      allocationId: allocation._id,
      employeeName: allocation.employeeName,
    });

    if (system.assignedTo) {
      await systemAudit.logEvent({
        system,
        eventType: 'note',
        title: 'Baseline Assignment (Migration)',
        description: `Historical assignment to ${allocation.employeeName} preserved from allocation records.`,
        metadata: {
          employeeId: allocation.employeeId,
          migrated: true,
          periodStart: allocation.createdAt,
        },
        performedByName: 'System Migration',
      });
    }

    created += 1;
  }

  return { created, skipped, totalAllocations: allocations.length };
}

async function migrateFromInventory(reqStub) {
  const trackedSerials = await collectTrackedSerials();
  const linkedInventoryIds = new Set(
    (await ITSystem.find({ inventoryItem: { $ne: null } }).select('inventoryItem')).map((s) =>
      String(s.inventoryItem)
    )
  );

  const items = await InventoryItem.find({
    componentType: { $in: INVENTORY_SYSTEM_TYPES },
  }).populate('assignedTo', 'name employeeId');

  let created = 0;
  let skipped = 0;

  for (const item of items) {
    if (linkedInventoryIds.has(String(item._id))) {
      skipped += 1;
      continue;
    }
    if (serialIsTracked(trackedSerials, item.serialNumber)) {
      skipped += 1;
      continue;
    }

    const payload = inventoryToSystemPayload(item);
    await createSystemFromPayload(payload, reqStub, {
      migratedFrom: 'inventory',
      inventoryItemId: item._id,
      componentType: item.componentType,
      brand: item.brand,
    });

    trackedSerials.add(item.serialNumber.trim().toLowerCase());
    created += 1;
  }

  return { created, skipped, totalCpuLaptopInInventory: items.length };
}

async function syncSystemIdCounter() {
  const allSystems = await ITSystem.find().select('systemId');
  let maxNum = 0;
  for (const s of allSystems) {
    const n = parseSystemNumber(s.systemId);
    if (n && n > maxNum) maxNum = n;
  }
  await syncCounterFromExisting(maxNum);
}

async function runSystemsMigration(actingUser = null) {
  const existingBefore = await ITSystem.countDocuments();
  const reqStub = actingUser ? { user: actingUser } : { user: { name: 'Migration', _id: null } };

  const fromAllocations = await migrateFromAllocations(reqStub);
  const fromInventory = await migrateFromInventory(reqStub);

  await syncSystemIdCounter();

  const totalSystems = await ITSystem.countDocuments();

  return {
    message: 'Migration completed.',
    existingBefore,
    fromAllocations,
    fromInventory,
    created: fromAllocations.created + fromInventory.created,
    skipped: fromAllocations.skipped + fromInventory.skipped,
    totalSystems,
    note:
      'Workstations come from Allocations (1 per employee). Additional CPUs/Laptops come from IT Inventory. Monitors, keyboards, and other peripherals stay in IT Inventory only.',
  };
}

async function runCli() {
  await mongoose.connect(process.env.MONGO_URI);
  console.log('Connected to MongoDB');
  const result = await runSystemsMigration();
  console.log(JSON.stringify(result, null, 2));
  await mongoose.disconnect();
  process.exit(0);
}

if (require.main === module) {
  runCli().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

module.exports = { runSystemsMigration, allocationToSystemPayload, inventoryToSystemPayload };
