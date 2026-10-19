const express = require('express');
const fs = require('fs');
const XLSX = require('xlsx');
const router = express.Router();
const Allocation = require('../models/Allocation');
const User = require('../models/User');
const ITSystem = require('../models/ITSystem');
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
const { exportCsv } = require('../services/allocationReportService');
const systemIdService = require('../services/systemIdService');
const qrCodeService = require('../services/qrCodeService');
const { generateUniqueBylineEmail } = require('../utils/userEmail');
const { jsonToCSV } = require('../utils/csvHelpers');

const IMPORT_PASSWORD = 'BYL@2026';

const normalizeHeader = (value) =>
  String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

const cleanCell = (value) =>
  value === undefined || value === null ? '' : String(value).trim();

const readField = (row, aliases) => {
  for (const alias of aliases) {
    const value = row[normalizeHeader(alias)];
    if (value !== undefined && value !== null && cleanCell(value)) return cleanCell(value);
  }
  return '';
};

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
  return ['excellent', 'good', 'fair', 'poor'].includes(condition)
    ? condition
    : 'good';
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
    .populate('allocatedTo', 'name email referenceCode')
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
    .populate('allocatedTo', 'name email referenceCode')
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
      const workbook = XLSX.readFile(req.file.path, { cellDates: true });
      const worksheet = workbook.Sheets[workbook.SheetNames[0]];
      const rawRows = XLSX.utils.sheet_to_json(worksheet, { defval: null });
      const sourceName = req.file.originalname;

      const rows = rawRows.map((rawRow, index) => ({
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

      if (rows.length === 0) {
        return res.status(400).json({ success: false, msg: 'The Excel file has no data rows' });
      }

      const firstRow = rows[0].values;
      const availableHeaders = new Set(Object.keys(firstRow));
      const hasAny = (aliases) => aliases.some((alias) => availableHeaders.has(normalizeHeader(alias)));
      const requiredHeaders = [
        { label: 'Reference Code', aliases: ['Reference Code', 'Ref Code'] },
        { label: 'User Name', aliases: ['User Name', 'Full Name', 'Employee Name', 'Name'] },
        { label: 'Department', aliases: ['Department', 'Dept'] },
      ];
      const missingHeaders = requiredHeaders
        .filter(({ aliases }) => !hasAny(aliases))
        .map(({ label }) => label);
      if (
        !hasAny(['Item Code', 'Inventory Code', 'Device ID', 'Byline Device ID'])
      ) {
        missingHeaders.push('Item Code or Device ID');
      }
      if (missingHeaders.length) {
        return res.status(400).json({
          success: false,
          msg: `Missing required columns: ${missingHeaders.join(', ')}`,
        });
      }

      const result = {
        totalRows: rows.length,
        usersCreated: 0,
        usersUpdated: 0,
        systemsCreated: 0,
        systemsUpdated: 0,
        allocationsCreated: 0,
        skipped: [],
        errors: [],
      };

      for (const { sourceRow, values, sourceDetails } of rows) {
        const referenceCode = readField(values, ['Reference Code', 'Ref Code']).toUpperCase();
        const name = readField(values, ['User Name', 'Full Name', 'Employee Name', 'Name']);
        const email = readField(values, ['Email', 'Email ID']).toLowerCase();
        const department = readField(values, ['Department', 'Dept']);
        const itemIdentifier = readField(values, [
          'Item Code',
          'Inventory Code',
          'Device ID',
          'Byline Device ID',
        ]);
        const quantity = Math.max(
          1,
          Number.parseInt(readField(values, ['Quantity', 'Qty']) || '1', 10) || 1
        );
        const purpose = readField(values, ['Purpose', 'Allocation Purpose']);

        if (!referenceCode || !name || !itemIdentifier) {
          result.errors.push({
            row: sourceRow,
            message: 'Reference Code, User Name, and Item Code/Device ID are required',
          });
          continue;
        }

        try {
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
              result.skipped.push({
                row: sourceRow,
                referenceCode,
                item: itemIdentifier,
                message: 'This allocation was already imported',
              });
              continue;
            }
            if (activeAllocation || system.assignedTo) {
              result.errors.push({
                row: sourceRow,
                referenceCode,
                item: itemIdentifier,
                message: 'IT System is already assigned',
              });
              continue;
            }
          }

          const deviceType = readField(values, [
            'System Type',
            'Device Type',
            'Device',
            'Type',
          ]);
          const manufacturer = readField(values, ['Manufacturer', 'Make', 'Brand']);
          const model = readField(values, ['Model']);
          const systemName =
            readField(values, ['System Name', 'Device Name', 'Item Name']) ||
            [manufacturer, model || deviceType].filter(Boolean).join(' ') ||
            `IT System ${itemIdentifier}`;
          const systemData = {
            name: systemName,
            externalDeviceId: itemIdentifier,
            serialNumber: readField(values, ['Serial Number', 'Serial No']) || undefined,
            manufacturer: manufacturer || undefined,
            model: model || undefined,
            description:
              readField(values, ['Description', 'System Description']) ||
              `Imported from ${sourceName}`,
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
              networkInterface:
                readField(values, ['Network Interface', 'Network']) || undefined,
            },
            hostname: readField(values, ['Hostname', 'Host Name']) || undefined,
            ipAddress: readField(values, ['IP Address', 'IP']) || undefined,
            macAddress: readField(values, ['MAC Address', 'MAC']) || undefined,
            vendor: readField(values, ['Vendor', 'Supplier']) || manufacturer || undefined,
            invoiceNumber: readField(values, ['Invoice', 'Invoice Number']) || undefined,
            invoiceDate: parseDate(readField(values, ['Invoice Date', 'Purchase Date'])),
            purchaseDate: parseDate(readField(values, ['Purchase Date', 'Invoice Date'])),
            warrantyYears:
              Number(readField(values, ['Warranty Years', 'Warranty Yrs'])) || undefined,
            warrantyExpiry: parseDate(
              readField(values, ['Warranty Expiry', 'Warranty Expiry Date'])
            ),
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
              createdBy: req.user._id,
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

          const importKey = `ALLOC:${referenceCode}:${system._id}`;
          const existingImport = await Allocation.findOne({ importKey });
          if (existingImport) {
            result.skipped.push({
              row: sourceRow,
              referenceCode,
              item: itemIdentifier,
              message: 'This allocation was already imported',
            });
            continue;
          }

          const activeAllocation = await Allocation.findOne({
            item: system._id,
            itemModel: 'ITSystem',
            status: { $in: ['active', 'overdue'] },
          });
          if (activeAllocation || system.assignedTo) {
            result.errors.push({
              row: sourceRow,
              referenceCode,
              item: itemIdentifier,
              message: 'IT System is already assigned',
            });
            continue;
          }

          const [userByReference, userByEmail] = await Promise.all([
            User.findOne({ referenceCode }),
            email ? User.findOne({ email }) : Promise.resolve(null),
          ]);

          if (
            userByReference &&
            userByEmail &&
            String(userByReference._id) !== String(userByEmail._id)
          ) {
            result.errors.push({
              row: sourceRow,
              referenceCode,
              message: 'Reference Code and email belong to different existing users',
            });
            continue;
          }

          let user = userByReference || userByEmail;

          if (user) {
            if (user.referenceCode && user.referenceCode !== referenceCode) {
              result.errors.push({
                row: sourceRow,
                referenceCode,
                message: `Email is already linked to Reference Code ${user.referenceCode}`,
              });
              continue;
            }
            let changed = false;
            if (!user.referenceCode) {
              user.referenceCode = referenceCode;
              changed = true;
            }
            if (user.name !== name) {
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
            if (changed) {
              await user.save();
              result.usersUpdated += 1;
            }
          } else {
            const generatedEmail = await generateUniqueBylineEmail(name, User);
            user = await User.create({
              name,
              email: email || generatedEmail,
              referenceCode,
              department,
              password: IMPORT_PASSWORD,
              role: 'user',
              isActive: true,
              isVerified: true,
              ssoProvider: 'local',
            });
            result.usersCreated += 1;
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
            createdBy: req.user._id,
            importKey,
            importSource: sourceName,
            sourceRow,
          });

          await allocation.save();
          try {
            await allocationSystemSync.assignSystem(
              system._id,
              user._id,
              req.user._id,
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
                ? `Duplicate value for ${Object.keys(
                    error.keyPattern || error.keyValue || {}
                  ).join(', ') || 'a unique field'}`
                : error.message,
          });
        }
      }

      return res.json({
        success: true,
        msg: `Imported ${result.allocationsCreated} allocations`,
        result,
      });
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

router.delete('/:id', auth, adminOrManager, asyncHandler(async (req, res) => {
  const allocation = await Allocation.findById(req.params.id);
  if (!allocation) return res.status(404).json({ success: false, msg: 'Allocation not found' });

  if (allocation.status === 'active') {
    return res.status(400).json({
      success: false,
      msg: 'Return or cancel active allocations before deleting',
    });
  }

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

      if (allocation.status === 'active') {
        result.skipped.push({ id, reason: 'Return or cancel active allocations before deleting' });
        continue;
      }

      await allocation.deleteOne();
      
      // Collect transaction for batch insert
      transactions.push({
        action: 'allocation_deleted',
        allocation: allocation._id,
        previousValue: { status: allocation.status },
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

  const allowedFields = ['status', 'notes', 'expectedReturnDate'];
  const filteredUpdates = {};
  for (const key of allowedFields) {
    if (updates[key] !== undefined) {
      filteredUpdates[key] = updates[key];
    }
  }

  if (Object.keys(filteredUpdates).length === 0) {
    return res.status(400).json({
      success: false,
      msg: 'No valid fields to update. Allowed fields: status, notes, expectedReturnDate',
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
