const express = require('express');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs').promises;
const XLSX = require('xlsx');
const router = express.Router();
const InventoryItem = require('../models/InventoryItem');
const Allocation = require('../models/Allocation');
const AssetTransaction = require('../models/AssetTransaction');
const ITSystem = require('../models/ITSystem');
const { auth, adminOrManager } = require('../middleware');
const { uploadDocument, uploadBillImage, handleMulterError } = require('../middleware/upload');
const { validatePagination, asyncHandler, buildSort } = require('../utils');
const csvHelpers = require('../utils/csvHelpers');
const bylineDeviceIdService = require('../services/bylineDeviceIdService');
const qrCodeService = require('../services/qrCodeService');
const gridfsService = require('../services/gridfsService');

/**
 * Normalize device type to standard category
 */
function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const CATEGORY_PATTERNS = {
  CPU: /cpu|cabinet/i,
  Monitors: /monitor/i,
  Keyboards: /keyboard/i,
  Mouse: /mouse/i,
  Cables: /cable/i,
  UPS: /\bups\b/i,
  Headphones: /headphone|headset/i,
  'Pen Tablets': /pen tab/i,
  Laptops: /laptop/i,
  NAS: /\bnas\b/i,
  Networking: /network|router|switch/i,
  Storage: /storage|\bhdd\b|\bssd\b/i,
  Printers: /printer/i,
  Accessories: /accessor/i,
  Consumables: /consumable/i,
};

function typeNameVariants(value) {
  const trimmed = String(value || '').trim();
  if (!trimmed) return [];
  const variants = new Set([trimmed]);
  const lower = trimmed.toLowerCase();
  if (trimmed.length > 4 && lower.endsWith('s') && !lower.endsWith('ss')) {
    variants.add(trimmed.slice(0, -1));
  } else if (trimmed.length > 3 && !lower.endsWith('s')) {
    variants.add(`${trimmed}s`);
  }
  return [...variants];
}

function exactNameMatcher(value) {
  return {
    $in: typeNameVariants(value).map(
      (variant) => new RegExp(`^\\s*${escapeRegex(variant)}\\s*$`, 'i')
    ),
  };
}

function itemTypeScopes({ deviceType, category }) {
  const scopes = [];
  const device = String(deviceType || '').trim();
  const group = String(category || '').trim();

  if (device) {
    const nameMatch = exactNameMatcher(device);
    scopes.push({ $or: [{ deviceType: nameMatch }, { category: nameMatch }] });
  }

  if (group) {
    const pattern = CATEGORY_PATTERNS[group];
    if (pattern) {
      scopes.push({
        $or: [
          { deviceType: pattern },
          { category: pattern },
        ],
      });
    } else {
      scopes.push({ category: group });
    }
  }

  return scopes;
}

function normalizeCategory(deviceName) {
  if (!deviceName) return 'Other';
  
  const text = String(deviceName).toLowerCase().trim();
  
  // Map device names to standard categories
  if (text.includes('cpu') || text.includes('cabinet')) return 'CPU';
  if (text.includes('monitor')) return 'Monitors';
  if (text.includes('keyboard')) return 'Keyboards';
  if (text.includes('mouse')) return 'Mouse';
  if (text.includes('cable')) return 'Cables';
  if (text.includes('ups')) return 'UPS';
  if (text.includes('headphone') || text.includes('headset')) return 'Headphones';
  if (text.includes('pen tab')) return 'Pen Tablets';
  if (text.includes('laptop')) return 'Laptops';
  if (text.includes('nas')) return 'NAS';
  if (text.includes('network') || text.includes('router') || text.includes('switch')) return 'Networking';
  if (text.includes('storage') || text.includes('hdd') || text.includes('ssd')) return 'Storage';
  if (text.includes('printer')) return 'Printers';
  if (text.includes('accessory') || text.includes('accessories')) return 'Accessories';
  if (text.includes('consumable')) return 'Consumables';
  
  // Return original if no match
  return deviceName;
}

router.get('/', auth, asyncHandler(async (req, res) => {
  const { page = 1, limit = 10, category, status, search, sortBy, sortOrder, trackingMode, deviceType, assetStatus, brand } = req.query;
  const { page: validPage, limit: validLimit } = validatePagination(page, limit);
  
  const query = { isRetired: { $ne: true } }; // Exclude retired items by default
  if (status) query.status = status;
  if (trackingMode) query.trackingMode = trackingMode;
  if (assetStatus) query.assetStatus = assetStatus;
  const typeScopes = itemTypeScopes({ deviceType, category });
  if (typeScopes.length) query.$and = typeScopes;
  if (brand && String(brand).trim()) {
    query.brand = {
      $regex: `^\\s*${escapeRegex(String(brand).trim())}\\s*$`,
      $options: 'i',
    };
  }
  if (search) {
    query.$or = [
      { itemCode: { $regex: search, $options: 'i' } },
      { name: { $regex: search, $options: 'i' } },
      { deviceId: { $regex: search, $options: 'i' } },
      { serialNumber: { $regex: search, $options: 'i' } },
      { bylineDeviceId: { $regex: search, $options: 'i' } },
      { brand: { $regex: search, $options: 'i' } },
    ];
  }
  
  const skip = (validPage - 1) * validLimit;
  
  const [items, total] = await Promise.all([
    InventoryItem.find(query)
      .sort(buildSort(sortBy, sortOrder, ['createdAt', 'name', 'itemCode', 'category', 'status', 'quantity', 'bylineDeviceId', 'deviceType', 'brand']))
      .skip(skip)
      .limit(validLimit)
      .lean(),
    InventoryItem.countDocuments(query),
  ]);

  const activeAllocations = await Allocation.find({
    item: { $in: items.map((item) => item._id) },
    itemModel: 'InventoryItem',
    status: { $in: ['active', 'overdue'] },
  })
    .populate('allocatedTo', 'name email referenceCode')
    .sort({ allocationDate: -1 })
    .lean();

  const inventoryIdentifiers = [
    ...new Set(
      items
        .flatMap((item) => [item.itemCode, item.deviceId, item.serialNumber])
        .filter(Boolean)
        .map((value) => String(value))
    ),
  ];
  const linkedSystems = inventoryIdentifiers.length
    ? await ITSystem.find({
        assignedTo: { $ne: null },
      })
        .populate('assignedTo', 'name email referenceCode')
        .lean()
    : [];

  const assignmentByItem = new Map();
  for (const allocation of activeAllocations) {
    const itemId = String(allocation.item);
    if (!assignmentByItem.has(itemId)) {
      assignmentByItem.set(itemId, {
        allocationId: allocation._id,
        allocationCode: allocation.allocationId,
        status: allocation.status,
        allocatedTo: allocation.allocatedTo,
        allocatedToName:
          allocation.allocatedTo?.name || allocation.allocatedToName || 'Unknown',
        allocationDate: allocation.allocationDate,
      });
    }
  }

  const systemByIdentifier = new Map();
  for (const system of linkedSystems) {
    for (const identifier of [
      system.externalDeviceId,
      system.systemId,
      system.serialNumber,
    ]) {
      if (identifier) systemByIdentifier.set(String(identifier).toLowerCase(), system);
    }
  }

  const itemsWithAssignments = items.map((item) => {
    const directAssignment = assignmentByItem.get(String(item._id));
    const linkedSystem =
      systemByIdentifier.get(String(item.deviceId || '').toLowerCase()) ||
      systemByIdentifier.get(String(item.itemCode || '').toLowerCase()) ||
      systemByIdentifier.get(String(item.serialNumber || '').toLowerCase());

    return {
      ...item,
      assignment:
        directAssignment ||
        (linkedSystem
          ? {
              systemId: linkedSystem._id,
              systemCode: linkedSystem.systemId,
              status: 'active',
              allocatedTo: linkedSystem.assignedTo,
              allocatedToName: linkedSystem.assignedTo?.name || 'Unknown',
              allocationDate: linkedSystem.assignedDate,
            }
          : null),
    };
  });
  
  res.json({
    success: true,
    items: itemsWithAssignments,
    pagination: {
      total,
      page: validPage,
      limit: validLimit,
      pages: Math.ceil(total / validLimit),
    },
  });
}));

router.get('/brands', auth, asyncHandler(async (req, res) => {
  const match = {
    isRetired: { $ne: true },
    brand: { $exists: true, $nin: [null, ''] },
  };
  const scopes = itemTypeScopes(req.query);
  if (scopes.length) match.$and = scopes;

  const rows = await InventoryItem.aggregate([
    {
      $match: match,
    },
    { $project: { brand: { $trim: { input: '$brand' } } } },
    { $match: { brand: { $ne: '' } } },
    {
      $group: {
        _id: { $toLower: '$brand' },
        brand: { $first: '$brand' },
      },
    },
    { $sort: { brand: 1 } },
  ]);

  res.json({
    success: true,
    brands: rows.map((row) => row.brand),
  });
}));

router.post(
  '/bill-image',
  auth,
  adminOrManager,
  uploadBillImage.single('billImage'),
  handleMulterError,
  asyncHandler(async (req, res) => {
    if (!req.file) {
      return res.status(400).json({ success: false, msg: 'No bill image uploaded' });
    }

    const billImage = await gridfsService.uploadBuffer({
      buffer: req.file.buffer,
      filename: req.file.originalname,
      contentType: req.file.mimetype,
      metadata: {
        uploadedBy: req.user._id,
        purpose: 'inventory-bill',
      },
    });

    res.status(201).json({
      success: true,
      msg: 'Bill image uploaded successfully',
      billImage,
    });
  })
);

router.get(
  '/bill-image/:fileId',
  auth,
  asyncHandler(async (req, res) => {
    const result = await gridfsService.getFileStream(req.params.fileId);
    if (!result) {
      return res.status(404).json({ success: false, msg: 'Bill image not found' });
    }

    res.set('Content-Type', result.file.contentType || 'application/octet-stream');
    res.set('Cache-Control', 'private, max-age=3600');
    result.stream.on('error', () => {
      if (!res.headersSent) {
        res.status(404).json({ success: false, msg: 'Bill image not found' });
      }
    });
    result.stream.pipe(res);
  })
);

router.delete(
  '/bill-image/:fileId',
  auth,
  adminOrManager,
  asyncHandler(async (req, res) => {
    await gridfsService.deleteFile(req.params.fileId);
    res.json({ success: true, msg: 'Bill image deleted' });
  })
);

router.get('/:id', auth, asyncHandler(async (req, res) => {
  const item = await InventoryItem.findById(req.params.id);
  if (!item) return res.status(404).json({ success: false, msg: 'Item not found' });
  res.json({ success: true, item });
}));

router.post('/', auth, adminOrManager, asyncHandler(async (req, res) => {
  const itemCode =
    req.body.itemCode?.trim() ||
    `IT-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`.toUpperCase();
  
  // Generate Byline Device ID if trackingMode is 'individual' and no ID provided
  let bylineDeviceId = req.body.bylineDeviceId?.trim().toUpperCase();
  if (req.body.trackingMode === 'individual' && !bylineDeviceId && req.body.deviceType) {
    bylineDeviceId = await bylineDeviceIdService.generateBylineDeviceId(req.body.deviceType);
  }
  
  const item = new InventoryItem({
    ...req.body,
    itemCode,
    bylineDeviceId,
    createdBy: req.user._id,
  });
  await item.save();
  res.status(201).json({ success: true, msg: 'Item created successfully', item });
}));

router.put('/:id', auth, adminOrManager, asyncHandler(async (req, res) => {
  const existing = await InventoryItem.findById(req.params.id).select('billImage');
  if (!existing) return res.status(404).json({ success: false, msg: 'Item not found' });

  const item = await InventoryItem.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });

  const prevFileId = existing.billImage?.fileId?.toString();
  const nextFileId = item.billImage?.fileId?.toString();
  if (prevFileId && prevFileId !== nextFileId) {
    gridfsService.deleteFile(prevFileId).catch(() => {});
  }

  res.json({ success: true, msg: 'Item updated successfully', item });
}));

// Get full allocation history / trail for an inventory item
router.get('/:id/allocation-history', auth, asyncHandler(async (req, res) => {
  const [allocations, reassignmentTransactions] = await Promise.all([
    Allocation.find({ item: req.params.id, itemModel: 'InventoryItem' })
      .populate('allocatedTo', 'name email referenceCode employeeId department')
      .populate('createdBy', 'name')
      .populate('returnedBy', 'name')
      .sort({ allocationDate: -1, createdAt: -1 })
      .lean(),
    AssetTransaction.find({
      inventoryItem: req.params.id,
      action: 'allocation_updated',
      'previousValue.allocatedToName': { $exists: true },
    })
      .populate('performedBy', 'name')
      .sort({ createdAt: -1 })
      .lean(),
  ]);

  const history = allocations.map((alloc) => ({
    _id: alloc._id,
    allocationId: alloc.allocationId,
    status: alloc.status,
    allocatedTo: alloc.allocatedTo || null,
    allocatedToName: alloc.allocatedTo?.name || alloc.allocatedToName || 'Unknown',
    employeeCode: alloc.allocatedTo?.referenceCode || alloc.allocatedTo?.employeeId || null,
    department: alloc.allocatedTo?.department || null,
    allocationDate: alloc.allocationDate || alloc.createdAt,
    actualReturnDate: alloc.actualReturnDate || null,
    expectedReturnDate: alloc.expectedReturnDate || null,
    createdAt: alloc.createdAt,
    updatedAt: alloc.updatedAt,
    createdBy: alloc.createdBy || null,
    returnedBy: alloc.returnedBy || null,
    condition: alloc.condition || {},
    purpose: alloc.purpose || null,
    notes: alloc.notes || null,
    returnNotes: alloc.returnNotes || null,
    quantity: alloc.quantity || 1,
  }));

  res.json({
    success: true,
    hasHistory: allocations.length > 0,
    allocationCount: allocations.length,
    history,
    reassignments: reassignmentTransactions.map((tx) => ({
      _id: tx._id,
      fromName: tx.previousValue?.allocatedToName || 'Unknown',
      toName: tx.newValue?.allocatedToName || 'Unknown',
      performedBy: tx.performedBy || null,
      reason: tx.reason || null,
      timestamp: tx.createdAt,
    })),
  });
}));

router.delete('/:id', auth, adminOrManager, asyncHandler(async (req, res) => {
  const item = await InventoryItem.findById(req.params.id);
  if (!item) return res.status(404).json({ success: false, msg: 'Item not found' });
  
  // Check for allocation history
  const allocations = await Allocation.find({ item: req.params.id, itemModel: 'InventoryItem' });
  
  if (allocations.length > 0) {
    // Soft delete: item has history
    item.isRetired = true;
    item.retiredDate = new Date();
    item.retiredReason = req.body.retiredReason || 'Deleted via UI';
    await item.save();
    
    return res.json({
      success: true,
      msg: 'Item retired (has allocation history)',
      deleted: false,
      retired: true,
    });
  } else {
    // Hard delete: no history
    await InventoryItem.findByIdAndDelete(req.params.id);
    return res.json({
      success: true,
      msg: 'Item deleted permanently',
      deleted: true,
    });
  }
}));

router.get('/export/csv', auth, adminOrManager, asyncHandler(async (req, res) => {
  const items = await InventoryItem.find().lean();
  const csv = csvHelpers.exportInventoryToCSV(items);
  res.header('Content-Type', 'text/csv');
  res.header('Content-Disposition', 'attachment; filename=inventory.csv');
  res.send(csv);
}));

// ===== NEW ASSET MANAGEMENT ROUTES =====

/**
 * POST /api/inventory/bulk-import
 * Excel bulk import preview
 */
router.post('/bulk-import', auth, adminOrManager, uploadDocument.single('file'), handleMulterError, asyncHandler(async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, msg: 'No file uploaded' });
  }

  try {
    // Parse Excel file
    const workbook = XLSX.readFile(req.file.path);
    const preview = [];
    let totalRows = 0;
    let duplicateCount = 0;
    let missingIdCount = 0;

    // Helper to normalize column headers (strips dots, spaces, underscores, hyphens)
    const normalizeHeader = (header) => {
      return String(header).trim().toLowerCase().replace(/[.\s_-]+/g, '');
    };

    // Helper to map columns
    const findColumn = (row, possibleNames) => {
      for (const name of possibleNames) {
        if (row[name] !== undefined && row[name] !== null && row[name] !== '') {
          return row[name];
        }
      }
      return null;
    };

    // Process each worksheet
    for (const sheetName of workbook.SheetNames) {
      const worksheet = workbook.Sheets[sheetName];
      const rows = XLSX.utils.sheet_to_json(worksheet, { defval: null });

      if (rows.length === 0) continue;

      // Normalize headers in first row
      const normalizedRows = rows.map(row => {
        const normalized = {};
        for (const key in row) {
          normalized[normalizeHeader(key)] = row[key];
        }
        return normalized;
      });

      for (let i = 0; i < normalizedRows.length; i++) {
        const row = normalizedRows[i];
        totalRows++;

        // Extract fields with multiple possible column names
        const srNo = findColumn(row, ['srno', 'sr no', 'sno', 'rowno', 'row']);
        const bylineDeviceId = findColumn(row, ['bylinedeviceid', 'deviceid', 'bylineid', 'assetid']);
        const device = findColumn(row, ['device', 'devicetype', 'category', 'type']);
        const make = findColumn(row, ['make', 'brand', 'manufacturer']);
        const serialNumber = findColumn(row, ['serialnumber', 'serialno', 'sn', 'serial']);
        const type = findColumn(row, ['type', 'model', 'variant']);
        const status = findColumn(row, ['status', 'assetstatus', 'condition']);
        const location = findColumn(row, ['location', 'site', 'office']);
        const purchaseDate = findColumn(row, ['purchasedate', 'dateofpurchase', 'buydate']);
        const warrantyExpiry = findColumn(row, ['warrantyexpiry', 'warranty', 'warrantydate']);
        const notes = findColumn(row, ['notes', 'remarks', 'comments']);

        // Device-specific fields
        const cpuBox = findColumn(row, ['cpubox', 'cabinet', 'case']);
        const cpuSerialNo = findColumn(row, ['cpuserialno', 'cpuserial', 'cabinetserial']);
        const processor = findColumn(row, ['processor', 'cpu', 'cpumodel']);
        const gpu = findColumn(row, ['gpu', 'graphicscard', 'graphics']);
        const ram = findColumn(row, ['ram', 'memory']);
        const hdd = findColumn(row, ['hdd', 'storage', 'harddisk', 'ssd']);
        const resolution = findColumn(row, ['resolution', 'screenresolution']);
        const refreshRate = findColumn(row, ['refreshrate', 'hz']);

        const validationErrors = [];

        // Validation
        if (!device) {
          validationErrors.push('Device type is required');
        }
        if (!make) {
          validationErrors.push('Make/Brand is required');
        }

        // Duplicate if an active item shares Byline Device ID OR Serial Number.
        // Soft-deleted (retired) items are ignored.
        let isDuplicate = false;
        let duplicateMatchedOn = '';
        let duplicateOf = null;
        let hasMissingId = false;

        const normalizedByline = bylineDeviceId
          ? String(bylineDeviceId).trim().toUpperCase()
          : '';
        const normalizedSerial =
          serialNumber && String(serialNumber).trim()
            ? String(serialNumber).trim()
            : '';

        if (!normalizedByline) {
          hasMissingId = true;
          missingIdCount++;
        }

        if (normalizedByline || normalizedSerial) {
          const orClauses = [];
          if (normalizedByline) orClauses.push({ bylineDeviceId: normalizedByline });
          if (normalizedSerial) orClauses.push({ serialNumber: normalizedSerial });

          const exists = await InventoryItem.findOne({
            $and: [{ $or: orClauses }, { isRetired: { $ne: true } }],
          }).select('bylineDeviceId serialNumber deviceType name category brand');

          if (exists) {
            isDuplicate = true;
            duplicateCount++;
            const bylineHit =
              normalizedByline &&
              String(exists.bylineDeviceId || '').toUpperCase() === normalizedByline;
            const serialHit =
              normalizedSerial &&
              String(exists.serialNumber || '').trim() === normalizedSerial;
            if (bylineHit && serialHit) duplicateMatchedOn = 'Byline ID + Serial Number';
            else if (bylineHit) duplicateMatchedOn = 'Byline Device ID';
            else if (serialHit) duplicateMatchedOn = 'Serial Number';
            else duplicateMatchedOn = 'Byline ID or Serial Number';

            duplicateOf = {
              source: 'inventory',
              deviceType: exists.deviceType || exists.name || exists.category || 'Unknown',
              category: exists.category || null,
              name: exists.name || null,
              brand: exists.brand || null,
              bylineDeviceId: exists.bylineDeviceId || null,
              serialNumber: exists.serialNumber || null,
            };
          }
        }

        // Build specifications object
        const specs = {};
        if (cpuBox) specs.cpuBox = cpuBox;
        if (cpuSerialNo) specs.cpuSerialNo = cpuSerialNo;
        if (processor) specs.processor = processor;
        if (gpu) specs.gpu = gpu;
        if (ram) specs.ram = ram;
        if (hdd) specs.storage = hdd;
        if (resolution) specs.resolution = resolution;
        if (refreshRate) specs.refreshRate = refreshRate;

        preview.push({
          row: i + 2, // Excel row number (1-indexed + header)
          sheet: sheetName,
          srNo,
          bylineDeviceId,
          device,
          make,
          serialNumber,
          type,
          status,
          location,
          purchaseDate,
          warrantyExpiry,
          notes,
          specs,
          isDuplicate,
          duplicateMatchedOn,
          duplicateOf,
          fileDuplicateWith: [],
          hasMissingId,
          validationErrors,
        });
      }
    }

    // Flag serial / byline collisions within the uploaded file itself
    const markFileDuplicate = (item, reason, peers) => {
      if (!item.isDuplicate) {
        item.isDuplicate = true;
        duplicateCount++;
      }
      if (!item.duplicateMatchedOn) {
        item.duplicateMatchedOn = reason;
      }
      item.fileDuplicateWith = peers
        .filter((peer) => peer.row !== item.row)
        .map((peer) => ({
          row: peer.row,
          device: peer.device || 'Unknown',
          serialNumber: peer.serialNumber || null,
          bylineDeviceId: peer.bylineDeviceId || null,
        }));
    };

    const serialGroups = new Map();
    const bylineGroups = new Map();
    for (const item of preview) {
      const serialKey = item.serialNumber
        ? String(item.serialNumber).trim().toLowerCase()
        : '';
      const bylineKey = item.bylineDeviceId
        ? String(item.bylineDeviceId).trim().toUpperCase()
        : '';
      if (serialKey) {
        if (!serialGroups.has(serialKey)) serialGroups.set(serialKey, []);
        serialGroups.get(serialKey).push(item);
      }
      if (bylineKey) {
        if (!bylineGroups.has(bylineKey)) bylineGroups.set(bylineKey, []);
        bylineGroups.get(bylineKey).push(item);
      }
    }
    for (const group of serialGroups.values()) {
      if (group.length < 2) continue;
      for (const item of group) {
        markFileDuplicate(item, 'Serial Number (in file)', group);
      }
    }
    for (const group of bylineGroups.values()) {
      if (group.length < 2) continue;
      for (const item of group) {
        markFileDuplicate(item, 'Byline Device ID (in file)', group);
      }
    }

    // Clean up uploaded file
    await fs.unlink(req.file.path);

    res.json({
      success: true,
      preview,
      totalRows,
      duplicateCount,
      missingIdCount,
    });
  } catch (error) {
    console.error('Excel import preview error:', error);
    // Clean up file on error
    try {
      await fs.unlink(req.file.path);
    } catch (unlinkError) {
      // Ignore
    }
    res.status(500).json({ success: false, msg: 'Failed to parse Excel file', error: error.message });
  }
}));

/**
 * POST /api/inventory/bulk-import/confirm
 * Confirm and save bulk import
 */
router.post('/bulk-import/confirm', auth, adminOrManager, asyncHandler(async (req, res) => {
  const {
    items,
    duplicatePolicy = 'skip',
    autoGenerateIds = false,
    idGenerationYear,
    replaceExisting = false,
  } = req.body;

  if (!items || !Array.isArray(items)) {
    return res.status(400).json({ success: false, msg: 'Items array is required' });
  }

  let imported = 0;
  let skipped = 0;
  let updated = 0;
  let replaced = 0;
  const errors = [];
  const skippedItems = [];

  // Replace mode: retire active inventory for device types/categories in this file
  // so the workbook becomes the new source of truth for those item types.
  if (replaceExisting) {
    const categories = new Set();
    const deviceTypes = new Set();
    for (const itemData of items) {
      if (itemData.device) {
        deviceTypes.add(String(itemData.device).trim());
        categories.add(normalizeCategory(itemData.device));
      }
    }

    if (categories.size > 0 || deviceTypes.size > 0) {
      const toReplace = await InventoryItem.find({
        isRetired: { $ne: true },
        $or: [
          ...(categories.size ? [{ category: { $in: [...categories] } }] : []),
          ...(deviceTypes.size ? [{ deviceType: { $in: [...deviceTypes] } }] : []),
          ...(deviceTypes.size ? [{ name: { $in: [...deviceTypes] } }] : []),
        ],
      });

      const stamp = Date.now();
      for (const existing of toReplace) {
        existing.isRetired = true;
        existing.retiredDate = new Date();
        existing.retiredReason = 'Replaced by Excel bulk import';
        existing.assetStatus = 'Retired';
        // Free unique bylineDeviceId so the same IDs can be re-imported
        if (existing.bylineDeviceId) {
          existing.bylineDeviceId = `${existing.bylineDeviceId}-REPLACED-${stamp}-${existing._id.toString().slice(-6)}`;
        }
        await existing.save();
        replaced++;
      }
    }
  }

  // When replacing, treat rows as new inserts (retired items no longer collide)
  const effectiveDuplicatePolicy = replaceExisting ? 'skip' : duplicatePolicy;

  for (const itemData of items) {
    try {
      // Skip items with validation errors
      if (itemData.validationErrors && itemData.validationErrors.length > 0) {
        skipped++;
        const reason = itemData.validationErrors.join(', ');
        errors.push({ row: itemData.row, error: reason });
        skippedItems.push({ 
          row: itemData.row, 
          reason,
          device: itemData.device,
          serialNumber: itemData.serialNumber,
          bylineDeviceId: itemData.bylineDeviceId
        });
        continue;
      }

      let bylineDeviceId = itemData.bylineDeviceId?.trim().toUpperCase();

      // Generate ID if missing and autoGenerateIds is true
      if (!bylineDeviceId && autoGenerateIds && itemData.device) {
        bylineDeviceId = await bylineDeviceIdService.generateBylineDeviceId(
          itemData.device,
          idGenerationYear
        );
      }

      // Check for duplicate by Byline Device ID or Serial Number (active items only)
      const duplicateQuery = [];
      if (bylineDeviceId) {
        duplicateQuery.push({ bylineDeviceId });
      }
      if (itemData.serialNumber && itemData.serialNumber.trim()) {
        duplicateQuery.push({ serialNumber: itemData.serialNumber.trim() });
      }

      const existingActive =
        !replaceExisting && duplicateQuery.length > 0
          ? await InventoryItem.findOne({
              $and: [{ $or: duplicateQuery }, { isRetired: { $ne: true } }],
            })
          : null;
      const existingRetired =
        !replaceExisting &&
        !existingActive &&
        duplicateQuery.length > 0
          ? await InventoryItem.findOne({
              $and: [{ $or: duplicateQuery }, { isRetired: true }],
            })
          : null;

      const applyImportFields = (target) => {
        let parsedSrNo = target.srNo;
        if (itemData.srNo !== null && itemData.srNo !== undefined && itemData.srNo !== '') {
          const num = Number(itemData.srNo);
          if (!Number.isNaN(num) && num > 0) {
            parsedSrNo = num;
          }
        }

        target.srNo = parsedSrNo;
        target.name = itemData.device || target.name;
        target.brand = itemData.make || target.brand;
        target.serialNumber = itemData.serialNumber || target.serialNumber;
        target.type = itemData.type || target.type;
        target.assetStatus = itemData.status || target.assetStatus || 'Available';
        target.location = itemData.location || target.location;
        target.notes = itemData.notes || target.notes;
        target.deviceType = itemData.device || target.deviceType;
        target.category = normalizeCategory(itemData.device) || target.category;
        if (bylineDeviceId) target.bylineDeviceId = bylineDeviceId;
        target.trackingMode = 'individual';
        target.isRetired = false;
        target.retiredDate = undefined;
        target.retiredReason = undefined;

        if (itemData.specs) {
          if (!target.specifications) {
            target.specifications = new Map();
          }
          for (const [key, value] of Object.entries(itemData.specs)) {
            target.specifications.set(key, String(value));
          }
          target.markModified('specifications');
        }
      };

      if (existingActive) {
        if (effectiveDuplicatePolicy === 'skip') {
          skipped++;
          let duplicateField = '';
          let duplicateValue = '';
          const existingType =
            existingActive.deviceType || existingActive.name || existingActive.category || 'item';
          if (existingActive.bylineDeviceId === bylineDeviceId) {
            duplicateField = 'Byline Device ID';
            duplicateValue = bylineDeviceId;
          } else if (existingActive.serialNumber === itemData.serialNumber?.trim()) {
            duplicateField = 'Serial Number';
            duplicateValue = itemData.serialNumber.trim();
          } else {
            duplicateField = 'Unknown field';
            duplicateValue = '';
          }
          const reason = `Duplicate ${duplicateField}: ${duplicateValue} (existing ${existingType})`;
          skippedItems.push({ 
            row: itemData.row, 
            reason,
            device: itemData.device,
            existingDevice: existingType,
            serialNumber: itemData.serialNumber,
            bylineDeviceId: itemData.bylineDeviceId
          });
          continue;
        } else if (effectiveDuplicatePolicy === 'error') {
          let duplicateField = '';
          const existingType =
            existingActive.deviceType || existingActive.name || existingActive.category || 'item';
          if (existingActive.bylineDeviceId === bylineDeviceId) {
            duplicateField = `Byline Device ID: ${bylineDeviceId}`;
          } else if (existingActive.serialNumber === itemData.serialNumber?.trim()) {
            duplicateField = `Serial Number: ${itemData.serialNumber.trim()}`;
          } else {
            duplicateField = 'Unknown field';
          }
          errors.push({
            row: itemData.row,
            error: `Duplicate ${duplicateField} (existing ${existingType})`,
          });
          continue;
        } else if (effectiveDuplicatePolicy === 'update') {
          applyImportFields(existingActive);
          await existingActive.save();
          updated++;
          continue;
        }
      }

      // Soft-deleted match: restore instead of failing unique bylineDeviceId
      if (existingRetired) {
        applyImportFields(existingRetired);
        await existingRetired.save();
        updated++;
        continue;
      }

      // Create new item
      const itemCode = `IT-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`.toUpperCase();
      
      // Parse srNo to number if it's a valid number, otherwise set to undefined
      let parsedSrNo = undefined;
      if (itemData.srNo !== null && itemData.srNo !== undefined && itemData.srNo !== '') {
        const num = Number(itemData.srNo);
        if (!isNaN(num) && num > 0) {
          parsedSrNo = num;
        }
      }
      
      const newItem = new InventoryItem({
        trackingMode: 'individual',
        itemCode,
        bylineDeviceId,
        srNo: parsedSrNo,
        name: itemData.device,
        category: normalizeCategory(itemData.device),
        deviceType: itemData.device,
        brand: itemData.make,
        serialNumber: itemData.serialNumber,
        type: itemData.type,
        assetStatus: itemData.status || 'Available',
        location: itemData.location,
        purchaseDate: itemData.purchaseDate ? new Date(itemData.purchaseDate) : undefined,
        warrantyExpiry: itemData.warrantyExpiry ? new Date(itemData.warrantyExpiry) : undefined,
        notes: itemData.notes,
        specifications: itemData.specs ? new Map(Object.entries(itemData.specs)) : new Map(),
        quantity: 1, // Individual assets have quantity 1
        status: 'in-stock',
        createdBy: req.user._id,
        importSource: 'Excel Bulk Import',
        sourceRow: itemData.row,
      });

      await newItem.save();
      imported++;
    } catch (error) {
      console.error(`Error importing row ${itemData.row}:`, error);
      errors.push({ row: itemData.row, error: error.message });
    }
  }

  const msgParts = [
    `${imported} imported`,
    updated ? `${updated} updated` : null,
    replaced ? `${replaced} replaced` : null,
    skipped ? `${skipped} skipped` : null,
  ].filter(Boolean);

  res.json({
    success: true,
    imported,
    skipped,
    updated,
    replaced,
    errors,
    skippedItems,
    msg: `Import complete: ${msgParts.join(', ')}`,
  });
}));

/**
 * GET /api/inventory/template
 * Download Excel template
 */
router.get('/template', auth, adminOrManager, asyncHandler(async (req, res) => {
  const workbook = XLSX.utils.book_new();

  // Device types and their specific columns
  const deviceTemplates = {
    'Monitor': {
      headers: ['Sr. No.', 'Byline Device ID', 'Device', 'Make', 'Serial No.', 'Type', 'Resolution', 'Refresh Rate', 'Status', 'Location', 'Purchase Date', 'Warranty Expiry', 'Notes'],
      samples: [
        [1, 'BYL/SC/26/01', 'Monitor', 'Dell', 'DL12345678', '24 inch', '1920x1080', '60Hz', 'Available', 'Office Floor 1', '2024-01-15', '2027-01-15', 'Primary display'],
        [2, '', 'Monitor', 'LG', 'LG87654321', '27 inch', '2560x1440', '144Hz', 'Available', 'Office Floor 2', '2024-03-20', '2027-03-20', 'Gaming monitor'],
      ],
    },
    'Keyboard': {
      headers: ['Sr. No.', 'Byline Device ID', 'Device', 'Make', 'Serial No.', 'Type', 'Status', 'Location', 'Purchase Date', 'Warranty Expiry', 'Notes'],
      samples: [
        [1, 'BYL/KB/26/01', 'Keyboard', 'Logitech', 'LK123456', 'Wireless', 'Available', 'Office Floor 1', '2024-01-15', '2026-01-15', 'Bluetooth keyboard'],
        [2, '', 'Keyboard', 'HP', 'HP789012', 'Wired', 'Available', 'Office Floor 2', '2024-02-10', '2026-02-10', 'Standard keyboard'],
      ],
    },
    'Mouse': {
      headers: ['Sr. No.', 'Byline Device ID', 'Device', 'Make', 'Serial No.', 'Type', 'Status', 'Location', 'Purchase Date', 'Warranty Expiry', 'Notes'],
      samples: [
        [1, 'BYL/MO/26/01', 'Mouse', 'Logitech', 'LM123456', 'Wireless', 'Available', 'Office Floor 1', '2024-01-15', '2026-01-15', 'Ergonomic mouse'],
        [2, '', 'Mouse', 'HP', 'HP234567', 'Wired', 'Available', 'Office Floor 2', '2024-02-20', '2026-02-20', 'Standard mouse'],
      ],
    },
    'CPU': {
      headers: ['Sr. No.', 'Byline Device ID', 'Device', 'Make', 'Serial No.', 'CPU Box', 'CPU Serial No.', 'Processor', 'GPU', 'RAM', 'HDD', 'Status', 'Location', 'Purchase Date', 'Warranty Expiry', 'Notes'],
      samples: [
        [1, 'BYL/CPU/26/01', 'CPU', 'Dell', 'DL12345', 'Dell Optiplex', 'DO789012', 'Intel Core i5-9400F', 'GeForce GTX 1650 4GB', '16GB DDR4', '512GB SSD + 1TB HDD', 'Available', 'Office Floor 1', '2024-01-10', '2027-01-10', 'Gaming workstation'],
        [2, '', 'CPU', 'HP', 'HP67890', 'HP Pro', 'HP456789', 'Intel Core i7-10700', 'Integrated', '32GB DDR4', '1TB SSD', 'Available', 'Office Floor 2', '2024-02-15', '2027-02-15', 'Development machine'],
      ],
    },
    'Pen Tab': {
      headers: ['Sr. No.', 'Byline Device ID', 'Device', 'Make', 'Serial No.', 'Type', 'Status', 'Location', 'Purchase Date', 'Warranty Expiry', 'Notes'],
      samples: [
        [1, 'BYL/PT/26/01', 'Pen Tab', 'XP-PEN', 'XP123456', 'Artist 12', 'Available', 'Design Room', '2024-01-20', '2026-01-20', 'Graphics tablet'],
        [2, '', 'Pen Tab', 'Wacom', 'WC789012', 'Intuos Pro', 'Available', 'Design Room', '2024-03-10', '2026-03-10', 'Professional tablet'],
      ],
    },
    'Laptop': {
      headers: ['Sr. No.', 'Byline Device ID', 'Device', 'Make', 'Serial No.', 'Type', 'Processor', 'GPU', 'RAM', 'Storage', 'Status', 'Location', 'Purchase Date', 'Warranty Expiry', 'Notes'],
      samples: [
        [1, 'BYL/LAP/26/01', 'Laptop', 'Acer Aspire Lite', 'AC123456', 'Aspire 5', 'Intel Core i5-1135G7', 'Integrated', '8GB', '512GB SSD', 'Available', 'Office', '2024-01-25', '2027-01-25', 'Portable workstation'],
        [2, '', 'Laptop', 'Dell Latitude', 'DL789012', 'Latitude 5420', 'Intel Core i7-1165G7', 'NVIDIA MX450', '16GB', '1TB SSD', 'Available', 'Office', '2024-02-28', '2027-02-28', 'Business laptop'],
      ],
    },
    'NAS': {
      headers: ['Sr. No.', 'Byline Device ID', 'Device', 'Make', 'Serial No.', 'Type', 'Status', 'Location', 'Purchase Date', 'Warranty Expiry', 'Notes'],
      samples: [
        [1, 'BYL/NAS/26/01', 'NAS', 'Synology DS1525+', 'SY123456', '5-bay storage', 'Available', 'Server Room', '2024-01-30', '2027-01-30', 'Main storage server'],
        [2, '', 'NAS', 'Synology DS923+', 'SY789012', '4-bay storage', 'Available', 'Server Room', '2024-03-15', '2027-03-15', 'Backup storage'],
      ],
    },
  };

  // Create worksheets
  for (const [deviceType, template] of Object.entries(deviceTemplates)) {
    const data = [template.headers, ...template.samples];
    const worksheet = XLSX.utils.aoa_to_sheet(data);
    
    // Set column widths
    worksheet['!cols'] = template.headers.map(() => ({ wch: 15 }));
    
    XLSX.utils.book_append_sheet(workbook, worksheet, deviceType);
  }

  // Write to buffer
  const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });

  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename=IT-Inventory-Template.xlsx');
  res.send(buffer);
}));

/**
 * GET /api/inventory/export/excel
 * Export all inventory to Excel
 */
router.get('/export/excel', auth, adminOrManager, asyncHandler(async (req, res) => {
  const items = await InventoryItem.find({ trackingMode: 'individual', isRetired: { $ne: true } }).lean();
  
  // Group by device type
  const grouped = {};
  for (const item of items) {
    const deviceType = item.deviceType || 'Other';
    if (!grouped[deviceType]) {
      grouped[deviceType] = [];
    }
    grouped[deviceType].push(item);
  }

  const workbook = XLSX.utils.book_new();

  // Create worksheet for each device type
  for (const [deviceType, deviceItems] of Object.entries(grouped)) {
    const rows = deviceItems.map(item => {
      const specs = item.specifications || new Map();
      return {
        'Sr. No.': item.srNo || '',
        'Byline Device ID': item.bylineDeviceId || '',
        'Device': item.deviceType || item.category || '',
        'Make': item.brand || '',
        'Serial No.': item.serialNumber || '',
        'Type': item.type || '',
        'Status': item.assetStatus || '',
        'Location': item.location || '',
        'Purchase Date': item.purchaseDate ? new Date(item.purchaseDate).toLocaleDateString() : '',
        'Warranty Expiry': item.warrantyExpiry ? new Date(item.warrantyExpiry).toLocaleDateString() : '',
        'Processor': specs.processor || specs.get?.('processor') || '',
        'GPU': specs.gpu || specs.get?.('gpu') || '',
        'RAM': specs.ram || specs.get?.('ram') || '',
        'Storage': specs.storage || specs.get?.('storage') || '',
        'Resolution': specs.resolution || specs.get?.('resolution') || '',
        'Notes': item.notes || '',
      };
    });

    if (rows.length > 0) {
      const worksheet = XLSX.utils.json_to_sheet(rows);
      worksheet['!cols'] = Object.keys(rows[0]).map(() => ({ wch: 15 }));
      XLSX.utils.book_append_sheet(workbook, worksheet, deviceType.substring(0, 31)); // Excel sheet name limit
    }
  }

  // Add "All Items" sheet
  const allRows = items.map(item => {
    const specs = item.specifications || new Map();
    return {
      'Byline Device ID': item.bylineDeviceId || '',
      'Device': item.deviceType || item.category || '',
      'Make': item.brand || '',
      'Serial No.': item.serialNumber || '',
      'Status': item.assetStatus || '',
      'Location': item.location || '',
      'Created': new Date(item.createdAt).toLocaleDateString(),
    };
  });

  if (allRows.length > 0) {
    const allSheet = XLSX.utils.json_to_sheet(allRows);
    XLSX.utils.book_append_sheet(workbook, allSheet, 'All Items');
  }

  const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
  const filename = `inventory-export-${new Date().toISOString().split('T')[0]}.xlsx`;

  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename=${filename}`);
  res.send(buffer);
}));

/**
 * POST /api/inventory/:id/qr
 * Generate QR code for asset
 */
router.post('/:id/qr', auth, adminOrManager, asyncHandler(async (req, res) => {
  const item = await InventoryItem.findById(req.params.id);
  if (!item) {
    return res.status(404).json({ success: false, msg: 'Item not found' });
  }

  if (!item.bylineDeviceId) {
    return res.status(400).json({ success: false, msg: 'Item must have a Byline Device ID to generate QR code' });
  }

  // Generate QR code
  const qrResult = await qrCodeService.generateAssetQRCode({ assetId: item.bylineDeviceId });
  
  // Update item
  item.qrCode = qrResult.qrCode;
  item.qrCodeData = qrResult.qrCodeData;
  await item.save();

  res.json({
    success: true,
    msg: 'QR code generated successfully',
    item,
    qrCode: qrResult.qrCode,
    qrCodeData: qrResult.qrCodeData,
  });
}));

module.exports = router;
