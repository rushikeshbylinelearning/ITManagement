const express = require('express');
const fs = require('fs');
const router = express.Router();
const Allocation = require('../models/Allocation');
const AssetTransaction = require('../models/AssetTransaction');
const {
  auth,
  adminOrManager,
  uploadDocument,
  handleMulterError,
  isStaff,
  ownsResource,
} = require('../middleware');
const { asyncHandler, buildSort } = require('../utils');
const inventoryAllocationSync = require('../services/inventoryAllocationSync');
const allocationSystemSync = require('../services/allocationSystemSync');
const allocationExcelImport = require('../services/allocationExcelImport');
const { exportCsv } = require('../services/allocationReportService');
const { jsonToCSV } = require('../utils/csvHelpers');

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
  const allocation = new Allocation({ ...req.body, createdBy: req.user._id });
  await allocation.save();
  
  if (allocation.itemType === 'system') {
    await allocationSystemSync.assignSystem(
      allocation.item,
      allocation.allocatedTo,
      req.user._id,
      allocation.purpose,
      allocation.notes
    );
  } else {
    await inventoryAllocationSync.onAllocationCreated(allocation);
  }
  
  res.status(201).json({ success: true, msg: 'Allocation created successfully', allocation });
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

  const allowedFields = ['status', 'notes', 'purpose', 'expectedReturnDate', 'sourceDetails'];
  const filteredUpdates = {};
  for (const key of allowedFields) {
    if (updates[key] !== undefined) {
      filteredUpdates[key] = updates[key];
    }
  }

  if (Object.keys(filteredUpdates).length === 0) {
    return res.status(400).json({
      success: false,
      msg: 'No valid fields to update. Allowed fields: status, notes, purpose, expectedReturnDate, sourceDetails',
    });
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
        previousValue[key] = allocation[key];
        allocation[key] = value;
        newValue[key] = value;
      }

      await allocation.save();

      // Collect transaction for batch insert
      transactions.push({
        action: 'allocation_updated',
        allocation: allocation._id,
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
