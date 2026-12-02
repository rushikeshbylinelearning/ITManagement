const express = require('express');
const fs = require('fs');
const router = express.Router();
const Allocation = require('../models/Allocation');
const AssetTransaction = require('../models/AssetTransaction');
const User = require('../models/User');
const InventoryItem = require('../models/InventoryItem');
const ITSystem = require('../models/ITSystem');
const {
  auth,
  adminOrManager,
  uploadDocument,
  handleMulterError,
  isStaff,
  ownsResource,
} = require('../middleware');
const { asyncHandler, buildSort, AppError } = require('../utils');
const inventoryAllocationSync = require('../services/inventoryAllocationSync');
const allocationSystemSync = require('../services/allocationSystemSync');
const allocationExcelImport = require('../services/allocationExcelImport');
const workstationKitService = require('../services/workstationKitService');
const { exportCsv } = require('../services/allocationReportService');
const { jsonToCSV } = require('../utils/csvHelpers');

const ACTIVE_ALLOCATION = { $in: ['active', 'overdue', 'partial-return'] };

const inferInventoryComponentKind = (item) => {
  const text = `${item?.deviceType || ''} ${item?.category || ''} ${item?.name || ''}`.toLowerCase();
  if (text.includes('monitor')) return 'monitor';
  if (text.includes('keyboard')) return 'keyboard';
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
  if (
    text.includes('cpu') ||
    text.includes('cabinet') ||
    text.includes('desktop') ||
    text.includes('laptop') ||
    text.includes('all in one')
  ) {
    return 'cpu';
  }
  if (text.includes('ups')) return 'ups';
  return 'other';
};

const buildInventorySourceDetails = (item, employee, componentKind) => {
  const details = {
    'Employee Code': employee.referenceCode || employee.employeeId || '',
    'Employee Name': employee.name || '',
    Role: employee.department || '',
  };

  // Device ID / Device are workstation-kit fields (e.g. BYL|SYS|01, DESKTOP).
  // Do not overwrite them with a component inventory code/type (e.g. BYL/CPU/26/01, CPU).

  if (componentKind === 'monitor') {
    if (item.brand) details['Monitor make'] = item.brand;
    if (item.serialNumber) details['Monitor Serial No'] = item.serialNumber;
  } else if (componentKind === 'keyboard') {
    if (item.brand) details['Keyboard make'] = item.brand;
    if (item.serialNumber) details['KB Serial No'] = item.serialNumber;
  } else if (componentKind === 'mouse') {
    if (item.brand) details['Mouse make'] = item.brand;
    if (item.serialNumber) details['Mouse Serial No'] = item.serialNumber;
  } else if (componentKind === 'mobile') {
    if (item.brand || item.name) details['Mobile make'] = item.brand || item.name;
    if (item.serialNumber || item.bylineDeviceId || item.itemCode) {
      details['Mobile Serial No'] =
        item.serialNumber || item.bylineDeviceId || item.itemCode;
    }
  } else if (componentKind === 'cpu') {
    if (item.brand || item.name) details['CPU Box'] = item.brand || item.name;
    if (item.serialNumber) details['CPU Serial No'] = item.serialNumber;
    const specs = item.specifications || {};
    if (specs.processor) details.Processor = specs.processor;
    if (specs.gpu || specs['Graphic Card']) {
      details.GPU = specs.gpu || specs['Graphic Card'];
    }
    if (specs.ram) details.RAM = specs.ram;
    if (specs.storage || specs.hdd) details.HDD = specs.storage || specs.hdd;
  }

  return Object.fromEntries(
    Object.entries(details).filter(([, value]) => String(value || '').trim())
  );
};

router.get(
  '/export',
  auth,
  adminOrManager,
  asyncHandler(async (req, res) => {
    const csv = await exportCsv({
      status: req.query.status,
      allocatedTo: req.query.allocatedTo,
    });
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="allocation-report.csv"'
    );
    res.send(csv);
  })
);

router.get('/', auth, asyncHandler(async (req, res) => {
  const { status, allocatedTo, sortBy, sortOrder } = req.query;
  const query = {};
  if (status) query.status = status;
  if (isStaff(req.user)) {
    if (allocatedTo) query.allocatedTo = allocatedTo;
  } else {
    query.allocatedTo = req.user._id;
  }
  
  const allocations = await Allocation.find(query)
    .populate('allocatedTo', 'name email referenceCode department')
    .populate('item')
    .sort(buildSort(sortBy, sortOrder, [
      'createdAt',
      'allocationDate',
      'expectedReturnDate',
      'itemName',
      'allocatedToName',
      'status',
    ]))
    .lean();
  
  res.json({ success: true, allocations });
}));

router.get('/:id', auth, asyncHandler(async (req, res) => {
  const allocation = await Allocation.findById(req.params.id)
    .populate('allocatedTo', 'name email referenceCode department')
    .populate('item')
    .populate('createdBy', 'name');
  
  if (!allocation) {
    return res.status(404).json({
      success: false,
      msg: 'Allocation not found',
    });
  }

  // Permission check: staff can view any, non-staff can only view their own
  if (!isStaff(req.user) && !ownsResource(req.user, allocation.allocatedTo)) {
    return res.status(403).json({
      success: false,
      msg: 'Access denied. You can only view your own allocations.',
    });
  }
  
  res.json({
    success: true,
    allocation,
  });
}));

router.post(
  '/import',
  auth,
  adminOrManager,
  uploadDocument.single('file'),
  handleMulterError,
  asyncHandler(async (req, res) => {
    if (!req.file) {
      return res.status(400).json({ success: false, msg: 'Select an Excel file to import' });
    }

    try {
      const replaceRaw = req.body?.replace;
      const replace =
        replaceRaw === true ||
        replaceRaw === 'true' ||
        replaceRaw === '1' ||
        replaceRaw === 'on';

      const outcome = await allocationExcelImport.importFromFile({
        filePath: req.file.path,
        sourceName: req.file.originalname,
        actorId: req.user._id,
        replace,
      });
      return res.status(outcome.status).json(outcome.body);
    } finally {
      fs.promises.unlink(req.file.path).catch(() => {});
    }
  })
);

router.post('/', auth, adminOrManager, asyncHandler(async (req, res) => {
  const {
    itemType,
    item,
    itemModel,
    itemName,
    itemCode,
    allocatedTo,
    quantity = 1,
    purpose,
    notes,
    expectedReturnDate,
    status = 'active',
  } = req.body;

  if (!allocatedTo) {
    throw new AppError('Select an employee to assign to', 400);
  }
  if (!item) {
    throw new AppError('Select an item to allocate', 400);
  }

  const employee = await User.findById(allocatedTo).select(
    'name email referenceCode employeeId department'
  );
  if (!employee) {
    throw new AppError('Selected employee was not found', 404);
  }

  const resolvedType = itemType === 'workstation' ? 'workstation' : itemType;
  if (resolvedType === 'system' || resolvedType === 'workstation') {
    const details = await workstationKitService.allocate(
      item,
      {
        userId: allocatedTo,
        purpose: purpose || 'Workstation allocation',
        notes,
        acknowledge: true,
      },
      req.user._id
    );
    return res.status(201).json({
      success: true,
      msg: 'Allocation created successfully',
      allocation: details?.allocations?.[0] || details,
      workstation: details?.workstation,
    });
  }

  const inventoryItem = await InventoryItem.findById(item);
  if (!inventoryItem) {
    throw new AppError('Inventory item not found', 404);
  }

  const activeAllocation = await Allocation.findOne({
    item: inventoryItem._id,
    itemModel: 'InventoryItem',
    status: ACTIVE_ALLOCATION,
  });
  if (activeAllocation) {
    throw new AppError('This inventory item is already allocated. Return it first.', 409);
  }

  const blockedStatuses = new Set(['Allocated', 'Retired', 'Lost', 'Maintenance']);
  if (blockedStatuses.has(inventoryItem.assetStatus)) {
    throw new AppError(
      `Inventory item is ${inventoryItem.assetStatus} and cannot be allocated`,
      409
    );
  }

  const componentKind =
    req.body.componentKind || inferInventoryComponentKind(inventoryItem);

  // Keep one logical kit row per employee: reuse their active importRowKey when present.
  const existingEmployeeAllocation = await Allocation.findOne({
    allocatedTo: employee._id,
    status: ACTIVE_ALLOCATION,
    importRowKey: { $exists: true, $ne: null },
  })
    .sort({ updatedAt: -1, createdAt: -1 })
    .select('importRowKey')
    .lean();

  const importRowKey =
    req.body.importRowKey ||
    existingEmployeeAllocation?.importRowKey ||
    `EMP:${employee._id}`;

  const sourceDetails = {
    ...buildInventorySourceDetails(inventoryItem, employee, componentKind),
    ...(req.body.sourceDetails && typeof req.body.sourceDetails === 'object'
      ? req.body.sourceDetails
      : {}),
  };

  const allocation = new Allocation({
    itemType: 'inventory',
    item: inventoryItem._id,
    itemModel: itemModel || 'InventoryItem',
    itemName: itemName || inventoryItem.name,
    itemCode:
      itemCode ||
      inventoryItem.bylineDeviceId ||
      inventoryItem.itemCode ||
      inventoryItem.serialNumber,
    allocatedTo: employee._id,
    allocatedToName: employee.name,
    quantity: Number(quantity) || 1,
    purpose,
    notes,
    expectedReturnDate: expectedReturnDate || undefined,
    status,
    createdBy: req.user._id,
    componentKind,
    importRowKey,
    sourceDetails,
  });
  await allocation.save();

  try {
    await inventoryAllocationSync.onAllocationCreated(allocation);
  } catch (syncError) {
    await allocation.deleteOne();
    throw syncError;
  }

  res.status(201).json({
    success: true,
    msg: 'Allocation created successfully',
    allocation,
  });
}));

router.put('/:id/return', auth, adminOrManager, asyncHandler(async (req, res) => {
  const allocation = await Allocation.findById(req.params.id);
  if (!allocation) return res.status(404).json({ success: false, msg: 'Allocation not found' });
  
  allocation.status = 'returned';
  allocation.actualReturnDate = new Date();
  allocation.returnNotes = req.body.returnNotes;
  allocation.condition.atReturn = req.body.condition;
  allocation.returnedBy = req.user._id;
  await allocation.save();
  
  if (allocation.itemType === 'system') {
    await allocationSystemSync.unassignSystem(
      allocation.item,
      req.user._id,
      'Allocation returned',
      allocation.returnNotes
    );
  } else {
    await inventoryAllocationSync.onAllocationReturned(allocation);
  }
  
  res.json({ success: true, msg: 'Allocation returned successfully', allocation });
}));

router.put('/:id/replace', auth, adminOrManager, asyncHandler(async (req, res) => {
  const { item, reason, notes, purpose } = req.body;
  if (!item) {
    throw new AppError('Select an inventory item to replace with', 400);
  }

  const allocation = await Allocation.findById(req.params.id);
  if (!allocation) {
    return res.status(404).json({ success: false, msg: 'Allocation not found' });
  }

  if (!ACTIVE_ALLOCATION.$in.includes(allocation.status)) {
    throw new AppError('Only active allocations can be replaced', 400);
  }

  if (allocation.itemType !== 'inventory' && allocation.itemType !== 'hr-inventory') {
    throw new AppError('Only inventory allocations can be replaced from IT inventory', 400);
  }

  if (String(allocation.item) === String(item)) {
    throw new AppError('Select a different inventory item to replace with', 400);
  }

  const inventoryItem = await InventoryItem.findById(item);
  if (!inventoryItem) {
    throw new AppError('Replacement inventory item not found', 404);
  }

  const activeAllocation = await Allocation.findOne({
    item: inventoryItem._id,
    itemModel: 'InventoryItem',
    status: ACTIVE_ALLOCATION,
  });
  if (activeAllocation) {
    throw new AppError('This inventory item is already allocated. Return it first.', 409);
  }

  const blockedStatuses = new Set(['Allocated', 'Retired', 'Lost', 'Maintenance']);
  if (blockedStatuses.has(inventoryItem.assetStatus)) {
    throw new AppError(
      `Inventory item is ${inventoryItem.assetStatus} and cannot be allocated`,
      409
    );
  }

  const employee = await User.findById(allocation.allocatedTo).select(
    'name email referenceCode employeeId department'
  );
  if (!employee) {
    throw new AppError('Allocated employee was not found', 404);
  }

  const previousKind =
    allocation.componentKind || inferInventoryComponentKind({ name: allocation.itemName });
  const componentKind =
    req.body.componentKind || inferInventoryComponentKind(inventoryItem) || previousKind;

  if (previousKind && componentKind && previousKind !== 'other' && componentKind !== 'other') {
    if (previousKind !== componentKind) {
      throw new AppError(
        `Replacement must be the same component type (${previousKind})`,
        400
      );
    }
  }

  const importRowKey = allocation.importRowKey || `EMP:${employee._id}`;

  allocation.status = 'replaced';
  allocation.actualReturnDate = new Date();
  allocation.returnNotes = reason || notes || 'Replaced with another inventory item';
  allocation.returnedBy = req.user._id;
  await allocation.save();

  try {
    await inventoryAllocationSync.onAllocationReturned(allocation);
  } catch (syncError) {
    allocation.status = 'active';
    allocation.actualReturnDate = undefined;
    allocation.returnNotes = undefined;
    allocation.returnedBy = undefined;
    await allocation.save();
    throw syncError;
  }

  const previousDetails = allocation.sourceDetails
    ? Object.fromEntries(allocation.sourceDetails)
    : {};
  const preservedKitDetails = {};
  if (previousDetails['Device ID']) {
    preservedKitDetails['Device ID'] = previousDetails['Device ID'];
  }
  if (previousDetails.Device) {
    preservedKitDetails.Device = previousDetails.Device;
  }

  const replacement = new Allocation({
    itemType: 'inventory',
    item: inventoryItem._id,
    itemModel: 'InventoryItem',
    itemName: inventoryItem.name,
    itemCode:
      inventoryItem.bylineDeviceId ||
      inventoryItem.itemCode ||
      inventoryItem.serialNumber,
    allocatedTo: employee._id,
    allocatedToName: employee.name,
    quantity: 1,
    purpose: purpose || allocation.purpose || 'Inventory replacement',
    notes: notes || reason || undefined,
    status: 'active',
    createdBy: req.user._id,
    componentKind,
    importRowKey,
    sourceDetails: {
      ...buildInventorySourceDetails(inventoryItem, employee, componentKind),
      ...preservedKitDetails,
    },
  });

  try {
    await replacement.save();
    await inventoryAllocationSync.onAllocationCreated(replacement);
  } catch (createError) {
    await replacement.deleteOne().catch(() => {});
    // Best-effort: keep previous allocation marked replaced; inventory already freed.
    throw createError;
  }

  const populated = await Allocation.findById(replacement._id)
    .populate('allocatedTo', 'name email referenceCode department')
    .populate('item');

  res.json({
    success: true,
    msg: 'Allocation component replaced successfully',
    allocation: populated,
    replaced: allocation,
  });
}));

router.put('/:id', auth, adminOrManager, asyncHandler(async (req, res) => {
  const allowed = ['status', 'purpose', 'notes', 'expectedReturnDate', 'quantity'];
  const updates = {};
  for (const key of allowed) {
    if (req.body[key] !== undefined) updates[key] = req.body[key];
  }

  const allocation = await Allocation.findByIdAndUpdate(req.params.id, updates, {
    new: true,
    runValidators: true,
  }).populate('allocatedTo', 'name email fullName');

  if (!allocation) return res.status(404).json({ success: false, msg: 'Allocation not found' });

  res.json({ success: true, msg: 'Allocation updated successfully', allocation });
}));

async function releaseAllocationAssignment(allocation, performedBy) {
  if (!['active', 'overdue'].includes(allocation.status)) return;

  if (allocation.itemType === 'system') {
    await allocationSystemSync.unassignSystem(
      allocation.item,
      performedBy,
      'Allocation deleted',
      'Released during allocation delete'
    );
  } else if (
    allocation.itemType === 'inventory' ||
    allocation.itemType === 'hr-inventory'
  ) {
    await inventoryAllocationSync.onAllocationReturned(allocation);
  }
}

router.delete('/:id', auth, adminOrManager, asyncHandler(async (req, res) => {
  const allocation = await Allocation.findById(req.params.id);
  if (!allocation) return res.status(404).json({ success: false, msg: 'Allocation not found' });

  await releaseAllocationAssignment(allocation, req.user._id);
  await allocation.deleteOne();
  res.json({ success: true, msg: 'Allocation deleted successfully' });
}));

// Bulk operations
router.post('/bulk-delete', auth, adminOrManager, asyncHandler(async (req, res) => {
  const { ids } = req.body;
  
  if (!ids || !Array.isArray(ids) || ids.length === 0) {
    return res.status(400).json({
      success: false,
      msg: 'Please provide an array of allocation IDs',
    });
  }

  const result = {
    success: true,
    deleted: 0,
    skipped: [],
    errors: [],
  };

  const transactions = [];

  for (const id of ids) {
    try {
      const allocation = await Allocation.findById(id);
      
      if (!allocation) {
        result.skipped.push({ id, reason: 'Allocation not found' });
        continue;
      }

      const previousStatus = allocation.status;
      await releaseAllocationAssignment(allocation, req.user._id);
      await allocation.deleteOne();
      
      // Collect transaction for batch insert
      transactions.push({
        action: 'allocation_deleted',
        allocation: allocation._id,
        previousValue: { status: previousStatus },
        newValue: { status: 'deleted' },
        reason: 'Bulk delete operation',
        performedBy: req.user._id,
      });

      result.deleted += 1;
    } catch (error) {
      result.errors.push({ id, message: error.message });
    }
  }

  // Batch insert all transactions
  if (transactions.length > 0) {
    await AssetTransaction.insertMany(transactions);
  }

  res.json(result);
}));

router.put('/bulk-update', auth, adminOrManager, asyncHandler(async (req, res) => {
  const { ids, updates } = req.body;
  
  if (!ids || !Array.isArray(ids) || ids.length === 0) {
    return res.status(400).json({
      success: false,
      msg: 'Please provide an array of allocation IDs',
    });
  }

  if (!updates || typeof updates !== 'object') {
    return res.status(400).json({
      success: false,
      msg: 'Please provide updates object',
    });
  }

  const allowedFields = [
    'status',
    'notes',
    'purpose',
    'expectedReturnDate',
    'sourceDetails',
    'allocatedTo',
  ];
  const filteredUpdates = {};
  for (const key of allowedFields) {
    if (updates[key] !== undefined) {
      filteredUpdates[key] = updates[key];
    }
  }

  if (Object.keys(filteredUpdates).length === 0) {
    return res.status(400).json({
      success: false,
      msg: 'No valid fields to update. Allowed fields: status, notes, purpose, expectedReturnDate, sourceDetails, allocatedTo',
    });
  }

  let reassignUser = null;
  if (filteredUpdates.allocatedTo) {
    reassignUser = await User.findById(filteredUpdates.allocatedTo).select(
      'name email referenceCode department'
    );
    if (!reassignUser) {
      return res.status(404).json({
        success: false,
        msg: 'Selected employee was not found',
      });
    }
  }

  const result = {
    success: true,
    updated: 0,
    skipped: [],
    errors: [],
  };

  const transactions = [];

  for (const id of ids) {
    try {
      const allocation = await Allocation.findById(id);
      
      if (!allocation) {
        result.skipped.push({ id, reason: 'Allocation not found' });
        continue;
      }

      const previousValue = {};
      const newValue = {};

      for (const [key, value] of Object.entries(filteredUpdates)) {
        if (key === 'sourceDetails') {
          previousValue[key] = allocation.sourceDetails
            ? Object.fromEntries(allocation.sourceDetails)
            : {};
          allocation.sourceDetails = value;
          allocation.markModified('sourceDetails');
          newValue[key] = value;
          continue;
        }
        if (key === 'allocatedTo') {
          previousValue.allocatedTo = allocation.allocatedTo;
          previousValue.allocatedToName = allocation.allocatedToName;
          allocation.allocatedTo = reassignUser._id;
          allocation.allocatedToName = reassignUser.name;
          newValue.allocatedTo = reassignUser._id;
          newValue.allocatedToName = reassignUser.name;
          continue;
        }
        previousValue[key] = allocation[key];
        allocation[key] = value;
        newValue[key] = value;
      }

      await allocation.save();

      if (reassignUser && ['active', 'overdue', 'partial-return'].includes(allocation.status)) {
        if (allocation.itemModel === 'ITSystem') {
          await ITSystem.updateOne(
            { _id: allocation.item },
            {
              $set: {
                assignedTo: reassignUser._id,
                assignedDate: new Date(),
                status: 'active',
              },
            }
          );
        }
      }

      // Collect transaction for batch insert
      transactions.push({
        action: 'allocation_updated',
        allocation: allocation._id,
        ...(allocation.itemModel === 'InventoryItem'
          ? { inventoryItem: allocation.item }
          : {}),
        previousValue,
        newValue,
        reason: 'Bulk update operation',
        performedBy: req.user._id,
      });

      result.updated += 1;
    } catch (error) {
      result.errors.push({ id, message: error.message });
    }
  }

  // Batch insert all transactions
  if (transactions.length > 0) {
    await AssetTransaction.insertMany(transactions);
  }

  res.json(result);
}));

// Bulk export endpoint: provides basic allocation fields for user-selected items
// This is separate from GET /export which uses allocationReportService for comprehensive
// reports with full IT System details, components, accessories, and software installations.
// Bulk export is designed for quick, lightweight exports of specific selected allocations.
router.post('/bulk-export', auth, adminOrManager, asyncHandler(async (req, res) => {
  const { ids } = req.body;
  
  if (!ids || !Array.isArray(ids) || ids.length === 0) {
    return res.status(400).json({
      success: false,
      msg: 'Please provide an array of allocation IDs',
    });
  }

  const allocations = await Allocation.find({ _id: { $in: ids } })
    .populate('allocatedTo', 'name email referenceCode department')
    .populate('item')
    .lean();

  if (allocations.length === 0) {
    return res.status(404).json({
      success: false,
      msg: 'No allocations found',
    });
  }

  // Prepare data for CSV with basic allocation fields
  const csvData = allocations.map(allocation => ({
    'Allocation ID': allocation.allocationId || allocation._id,
    'Item Type': allocation.itemType,
    'Item Name': allocation.itemName,
    'Item Code': allocation.itemCode,
    'Allocated To': allocation.allocatedTo?.name || '',
    'Reference Code': allocation.allocatedTo?.referenceCode || '',
    'Email': allocation.allocatedTo?.email || '',
    'Department': allocation.allocatedTo?.department || '',
    'Quantity': allocation.quantity,
    'Status': allocation.status,
    'Allocation Date': allocation.allocationDate ? new Date(allocation.allocationDate).toISOString().split('T')[0] : '',
    'Expected Return': allocation.expectedReturnDate ? new Date(allocation.expectedReturnDate).toISOString().split('T')[0] : '',
    'Actual Return': allocation.actualReturnDate ? new Date(allocation.actualReturnDate).toISOString().split('T')[0] : '',
    'Purpose': allocation.purpose || '',
    'Notes': allocation.notes || '',
  }));

  const fieldOrder = [
    'Allocation ID',
    'Item Type',
    'Item Name',
    'Item Code',
    'Allocated To',
    'Reference Code',
    'Email',
    'Department',
    'Quantity',
    'Status',
    'Allocation Date',
    'Expected Return',
    'Actual Return',
    'Purpose',
    'Notes',
  ];

  const csv = jsonToCSV(csvData, fieldOrder);

  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="allocations-export.csv"');
  res.send(csv);
}));

module.exports = router;
