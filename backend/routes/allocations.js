// routes/allocations.js

const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const multer = require('multer');
const xlsx = require('xlsx');
const Allocation = require('../models/Allocation');
const InventoryItem = require('../models/InventoryItem');
const User = require('../models/User');
const ITSystem = require('../models/ITSystem');
const { protect, authorize } = require('../middleware/auth');
const {
    syncLinkedSystemFromAllocation,
    unlinkSystemOnAllocationDelete,
    reconcileOrphanAssignedSystems,
    deduplicateDuplicateEmployeeRecords,
} = require('../services/allocationSystemSync');
const {
    buildInventorySerialMap,
    validateAndEnrichAllocationFields,
} = require('../services/allocationImportValidation');
const { reconcileInventoryFromAllocations } = require('../services/inventoryAllocationSync');

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

/** Excel column headers → allocation schema fields */
const EXCEL_FIELD_MAP = {
    'Employee Code': 'employeeId',
    'Employee Name': 'employeeName',
    'Role': 'role',
    'Monitor make': 'monitorMake',
    'Monitor Serial No': 'monitorSerialNo',
    'Keyboard make': 'keyboardMake',
    'KB Serial No': 'kbSerialNo',
    'Mouse make': 'mouseMake',
    'Mouse Serial No': 'mouseSerialNo',
    'UPS make': 'upsMake',
    'UPS Serial No': 'upsSerialNo',
    'CPU Box': 'cpuBox',
    'CPU Serial No': 'cpuSerialNo',
    'Processor': 'processor',
    'GPU': 'gpu',
    'RAM': 'ram',
    'HDD': 'hdd',
    'HeadPhone': 'headphoneMake',
    'Serial No': 'headphoneSn',
};

/** Map common Excel header variants → canonical keys used in EXCEL_FIELD_MAP */
const CANONICAL_HEADERS = {
    'system id': 'SYSTEM ID',
    'employee code': 'Employee Code',
    'employee name': 'Employee Name',
    'role': 'Role',
    'monitor make': 'Monitor make',
    'monitor serial no': 'Monitor Serial No',
    'keyboard make': 'Keyboard make',
    'kb serial no': 'KB Serial No',
    'mouse make': 'Mouse make',
    'mouse serial no': 'Mouse Serial No',
    'ups make': 'UPS make',
    'ups serial no': 'UPS Serial No',
    'cpu box': 'CPU Box',
    'cpu serial no': 'CPU Serial No',
    'processor': 'Processor',
    'gpu': 'GPU',
    'ram': 'RAM',
    'hdd': 'HDD',
    'headphone': 'HeadPhone',
    'head phone': 'HeadPhone',
    'serial no': 'Serial No',
    'email': 'Email',
    'email id': 'Email',
    'e-mail': 'Email',
    'mail id': 'Email',
    'mail': 'Email',
};

const normalizeHeaderKey = (key) => key.trim().replace(/\s+/g, ' ');

const normalizeEmployeeCode = (raw) => {
    if (raw === undefined || raw === null || raw === '') return '';
    let code = String(raw).trim();
    if (code.startsWith('#')) code = code.slice(1).trim();
    if (/^\d+\.0+$/.test(code)) code = code.replace(/\.0+$/, '');
    return code;
};

const escapeRegex = (str) => String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const normalizeExcelRow = (row) => {
    const trimmed = {};
    for (const key of Object.keys(row)) {
        if (!Object.prototype.hasOwnProperty.call(row, key)) continue;
        const normalized = normalizeHeaderKey(key);
        const lookup = normalized.toLowerCase();
        const canonical = CANONICAL_HEADERS[lookup] || normalized;
        trimmed[canonical] = row[key];
    }
    return trimmed;
};

const mapExcelRowToFields = (trimmedRow) => {
    const fields = {};
    for (const [excelKey, dbKey] of Object.entries(EXCEL_FIELD_MAP)) {
        const raw = trimmedRow[excelKey];
        if (raw === undefined || raw === null) continue;
        const value = String(raw).trim();
        if (value) fields[dbKey] = value;
    }
    return fields;
};

const isBlankImportRow = (trimmedRow) => {
    const values = Object.values(trimmedRow).map((v) => String(v ?? '').trim());
    return values.every((v) => !v);
};

const resolveAllocationAndUser = async (trimmedRow) => {
    const employeeCode = normalizeEmployeeCode(trimmedRow['Employee Code']);
    const employeeName = String(trimmedRow['Employee Name'] || '').trim();

    const codeVariants = [...new Set(
        [employeeCode, employeeCode ? `#${employeeCode}` : ''].filter(Boolean)
    )];

    let user = null;
    for (const code of codeVariants) {
        user = await User.findOne({ employeeId: code });
        if (user) break;
        user = await User.findOne({
            employeeId: { $regex: new RegExp(`^#?${escapeRegex(code)}$`, 'i') },
        });
        if (user) break;
    }

    let allocation = null;
    if (user) {
        allocation = await Allocation.findOne({ user: user._id })
            || await Allocation.findOne({ employeeId: user.employeeId });
    }

    if (!allocation && employeeCode) {
        allocation = await Allocation.findOne({ employeeId: employeeCode })
            || await Allocation.findOne({ employeeId: `#${employeeCode}` });
        if (allocation && !user) {
            user = await User.findById(allocation.user);
        }
    }

    if (!allocation && employeeName) {
        allocation = await Allocation.findOne({
            employeeName: { $regex: new RegExp(`^${escapeRegex(employeeName)}$`, 'i') },
        });
        if (allocation && !user) {
            user = await User.findById(allocation.user);
        }
    }

    return { user, allocation, employeeCode };
};

const VALID_USER_ROLES = new Set(['admin', 'user', 'intern', 'employee']);

const mapRoleFromSheet = (role) => {
    const normalized = String(role || '').trim().toLowerCase();
    return VALID_USER_ROLES.has(normalized) ? normalized : 'employee';
};

const isValidEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || '').trim());

const extractEmailFromRow = (trimmedRow) => {
    const raw = trimmedRow['Email'];
    if (raw === undefined || raw === null || raw === '') return '';
    const email = String(raw).trim().toLowerCase();
    return isValidEmail(email) ? email : '';
};

const isPlaceholderImportEmail = (email) => /@import\.bylinelms\.local$/i.test(email || '')
    || /@example\.com$/i.test(email || '');

const buildImportEmail = async (employeeId) => {
    const base = String(employeeId).toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '') || 'staff';
    let email = `${base}@import.bylinelms.local`;
    let suffix = 0;
    while (await User.findOne({ email })) {
        suffix += 1;
        email = `${base}.${suffix}@import.bylinelms.local`;
    }
    return email;
};

const resolveEmailForImport = async (trimmedRow, employeeId, existingUserId = null) => {
    const fromSheet = extractEmailFromRow(trimmedRow);
    if (fromSheet) {
        const query = { email: fromSheet };
        if (existingUserId) query._id = { $ne: existingUserId };
        const taken = await User.findOne(query);
        if (!taken) return fromSheet;
    }
    return buildImportEmail(employeeId);
};

const syncUserEmailFromSheet = async (user, trimmedRow) => {
    const fromSheet = extractEmailFromRow(trimmedRow);
    if (!fromSheet || !isPlaceholderImportEmail(user.email)) return user;
    const taken = await User.findOne({ email: fromSheet, _id: { $ne: user._id } });
    if (taken) return user;
    return User.findByIdAndUpdate(user._id, { email: fromSheet }, { new: true });
};

const generateUniqueEmployeeId = async (employeeName) => {
    const slug = String(employeeName).trim().toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 28) || 'STAFF';
    let candidate = `IMP-${slug}`;
    let suffix = 0;
    while (await User.findOne({ employeeId: candidate })) {
        suffix += 1;
        candidate = `IMP-${slug}-${suffix}`;
    }
    return candidate;
};

/** Find existing user or create one when the row has a name and/or employee code */
const ensureUserFromImportRow = async (trimmedRow) => {
    const employeeCode = normalizeEmployeeCode(trimmedRow['Employee Code']);
    const employeeName = String(trimmedRow['Employee Name'] || '').trim();

    if (!employeeCode && !employeeName) {
        return { user: null, skip: true, reason: 'Missing Employee Code and Employee Name' };
    }

    const { user: existingUser } = await resolveAllocationAndUser(trimmedRow);
    if (existingUser) {
        const synced = await syncUserEmailFromSheet(existingUser, trimmedRow);
        return { user: synced, created: false, emailUpdated: synced.email !== existingUser.email };
    }

    if (employeeName) {
        const byName = await User.findOne({
            name: { $regex: new RegExp(`^${escapeRegex(employeeName)}$`, 'i') },
        });
        if (byName) {
            const synced = await syncUserEmailFromSheet(byName, trimmedRow);
            return { user: synced, created: false, emailUpdated: synced.email !== byName.email };
        }
    }

    const finalEmployeeId = employeeCode || await generateUniqueEmployeeId(employeeName);
    const finalName = employeeName || finalEmployeeId;

    const existingById = await User.findOne({ employeeId: finalEmployeeId });
    if (existingById) {
        const synced = await syncUserEmailFromSheet(existingById, trimmedRow);
        return { user: synced, created: false, emailUpdated: synced.email !== existingById.email };
    }

    const email = await resolveEmailForImport(trimmedRow, finalEmployeeId);
    const salt = await bcrypt.genSalt(10);
    const password = await bcrypt.hash(crypto.randomBytes(16).toString('hex'), salt);

    try {
        const user = await User.create({
            name: finalName,
            email,
            password,
            employeeId: finalEmployeeId,
            role: mapRoleFromSheet(trimmedRow['Role']),
        });
        return { user, created: true };
    } catch (err) {
        if (err.code === 11000) {
            const dup = await User.findOne({ employeeId: finalEmployeeId })
                || (employeeName
                    ? await User.findOne({ name: { $regex: new RegExp(`^${escapeRegex(employeeName)}$`, 'i') } })
                    : null);
            if (dup) return { user: dup, created: false };
        }
        throw err;
    }
};

const applyAllocationUpdate = async (oldAllocation, reqBody, user) => {
    const oldSerials = new Set(getSerialNumbers(oldAllocation));
    const newSerials = new Set(getSerialNumbers(reqBody));

    const serialsToAssign = [...newSerials].filter((sn) => !oldSerials.has(sn));
    const serialsToUnassign = [...oldSerials].filter((sn) => !newSerials.has(sn));

    if (serialsToAssign.length > 0) {
        await InventoryItem.updateMany(
            { serialNumber: { $in: serialsToAssign } },
            { $set: { status: 'Assigned', assignedTo: user._id } }
        );
    }
    if (serialsToUnassign.length > 0) {
        await InventoryItem.updateMany(
            { serialNumber: { $in: serialsToUnassign } },
            { $set: { status: 'Unassigned' }, $unset: { assignedTo: '' } }
        );
    }

    const updatePayload = { $set: {}, $unset: {} };
    reqBody.employeeName = user.name;
    reqBody.user = user._id;
    reqBody.employeeId = user.employeeId;

    const allKeys = new Set([...Object.keys(oldAllocation), ...Object.keys(reqBody)]);

    for (const key of allKeys) {
        if (key === '_id' || key === '__v' || key === 'createdAt' || key === 'updatedAt') continue;

        const newValue = reqBody[key];
        if (newValue !== null && newValue !== '' && newValue !== undefined) {
            updatePayload.$set[key] = newValue;
        } else if (Allocation.schema.path(key) && Object.prototype.hasOwnProperty.call(reqBody, key)) {
            updatePayload.$unset[key] = '';
        }
    }

    if (Object.keys(updatePayload.$set).length === 0) delete updatePayload.$set;
    if (Object.keys(updatePayload.$unset).length === 0) delete updatePayload.$unset;

    const updatedAllocation = await Allocation.findByIdAndUpdate(
        oldAllocation._id,
        updatePayload,
        { new: true, runValidators: true }
    );

    return updatedAllocation;
};

// ✅ Apply 'protect' middleware to all routes in this file.
// Every endpoint from here on will require a valid login session.
router.use(protect);

// Helper function to extract all non-empty serial numbers from an allocation document
const getSerialNumbers = (doc) => {
    const serialFields = [
        'monitorSerialNo', 'monitorSerialNo2', 'kbSerialNo', 'mouseSerialNo', 'upsSerialNo',
        'cpuSerialNo', 'penTabSn', 'headphoneSn', 'laptopSerialNo'
    ];
    const serials = new Set();
    for (const field of serialFields) {
        if (doc[field] && typeof doc[field] === 'string' && doc[field].trim()) {
            serials.add(doc[field].trim());
        }
    }
    return Array.from(serials);
};


// @route   GET /api/allocations
// @desc    Get all allocation records
// @access  Private (Admin/Technician)
router.get('/', authorize('admin', 'technician'), async (req, res) => {
    try {
        const allocationRecords = await Allocation.find().sort({ employeeName: 1 });
        return res.json(allocationRecords);
    } catch (err) {
        console.error('--- 🚨 API ERROR in GET /api/allocations: ---', err);
        return res.status(500).send('Server Error');
    }
});


// @route   POST /api/allocations
// @desc    Create a new allocation record
// @access  Private (Admin/Technician)
router.post('/', authorize('admin', 'technician'), async (req, res) => {
    try {
        const { employeeId } = req.body;
        const user = await User.findOne({ employeeId });

        if (!user) {
            return res.status(404).json({ message: 'User with given Employee ID not found.' });
        }

        req.body.employeeName = user.name;
        req.body.user = user._id;

        const existingAllocation = await Allocation.findOne({ user: user._id });
        if (existingAllocation) {
            return res.status(409).json({
                message: 'This employee already has an allocation. Open their row in the table and edit it instead of creating a new one.',
            });
        }

        const cleanBody = { ...req.body };
        Object.keys(cleanBody).forEach(key => {
            if (cleanBody[key] === null || cleanBody[key] === '') {
                delete cleanBody[key];
            }
        });
        
        const serialsToAssign = getSerialNumbers(cleanBody);

        if (serialsToAssign.length > 0) {
            await InventoryItem.updateMany(
                { serialNumber: { $in: serialsToAssign } },
                { $set: { status: 'Assigned', assignedTo: user._id } }
            );
        }

        const newAllocation = new Allocation(cleanBody);
        await newAllocation.save();
        await syncLinkedSystemFromAllocation(newAllocation, req);
        res.status(201).json(newAllocation);
    } catch (err) {
        console.error('--- 🚨 API ERROR in POST /api/allocations: ---', err);
        if (err.code === 11000) {
            return res.status(409).json({ message: 'An allocation for this employee already exists.' });
        }
        res.status(500).json({ message: 'Server Error creating allocation.', error: err.message });
    }
});


// @route   POST /api/allocations/import
// @desc    Bulk-update existing allocations from an Excel sheet
// @access  Private (Admin/Technician)
router.post('/import', authorize('admin', 'technician'), upload.single('file'), async (req, res) => {
    if (!req.file) {
        return res.status(400).json({ message: 'No file uploaded.' });
    }

    try {
        const workbook = xlsx.read(req.file.buffer, { type: 'buffer' });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const jsonData = xlsx.utils.sheet_to_json(worksheet, { defval: '' });

        if (jsonData.length === 0) {
            return res.status(400).json({ message: 'The Excel sheet is empty or has an invalid format.' });
        }

        const firstRow = normalizeExcelRow(jsonData[0]);
        const hasEmployeeCode = Object.keys(firstRow).some((k) => k === 'Employee Code');
        const hasEmployeeName = Object.keys(firstRow).some((k) => k === 'Employee Name');
        if (!hasEmployeeCode && !hasEmployeeName) {
            return res.status(400).json({
                message: 'Invalid sheet format. Expected column "Employee Code" or "Employee Name".',
                detectedHeaders: Object.keys(firstRow),
            });
        }

        let updatedCount = 0;
        let blankRows = 0;
        const skipped = [];
        const warnings = [];
        const inventoryMap = await buildInventorySerialMap();

        for (let i = 0; i < jsonData.length; i++) {
            const trimmedRow = normalizeExcelRow(jsonData[i]);

            if (isBlankImportRow(trimmedRow)) {
                blankRows += 1;
                continue;
            }

            const employeeCode = normalizeEmployeeCode(trimmedRow['Employee Code']);
            const employeeName = String(trimmedRow['Employee Name'] || '').trim();

            let user;
            let allocation;
            try {
                const ensured = await ensureUserFromImportRow(trimmedRow);
                if (ensured.skip) {
                    skipped.push({
                        row: i + 2,
                        employeeCode: employeeCode || undefined,
                        employeeName: employeeName || undefined,
                        reason: ensured.reason,
                    });
                    continue;
                }
                user = ensured.user;
                if (ensured.created) {
                    warnings.push({
                        row: i + 2,
                        employeeCode: user.employeeId,
                        reason: `Created user "${user.name}" (${user.employeeId})`,
                    });
                } else if (ensured.emailUpdated) {
                    warnings.push({
                        row: i + 2,
                        employeeCode: user.employeeId,
                        reason: `Updated email to ${user.email} from Excel`,
                    });
                }
            } catch (userErr) {
                skipped.push({
                    row: i + 2,
                    employeeCode: employeeCode || undefined,
                    employeeName: employeeName || undefined,
                    reason: userErr.message || 'Could not create user',
                });
                continue;
            }

            const resolved = await resolveAllocationAndUser(trimmedRow);
            allocation = resolved.allocation;
            if (!allocation && user) {
                allocation = await Allocation.findOne({ user: user._id })
                    || await Allocation.findOne({ employeeId: user.employeeId });
            }

            const excelFields = mapExcelRowToFields(trimmedRow);
            const validation = validateAndEnrichAllocationFields(excelFields, user._id, inventoryMap);

            if (!validation.valid) {
                skipped.push({
                    row: i + 2,
                    employeeCode: user.employeeId,
                    employeeName: user.name,
                    reason: validation.errors.join('; '),
                });
                continue;
            }

            validation.warnings.forEach((w) => {
                warnings.push({
                    row: i + 2,
                    employeeCode: user.employeeId,
                    reason: w,
                });
            });

            const enrichedFields = validation.enriched;
            const systemIdRaw = String(trimmedRow['SYSTEM ID'] || '').trim();
            const canSyncSystem = validation.serialsValidated > 0;

            try {
                if (!allocation) {
                    allocation = new Allocation({
                        user: user._id,
                        employeeId: user.employeeId,
                        employeeName: user.name,
                        role: enrichedFields.role || user.role || '',
                        ...enrichedFields,
                    });
                    await allocation.save();
                    const serialsToAssign = getSerialNumbers(allocation.toObject());
                    if (serialsToAssign.length > 0) {
                        await InventoryItem.updateMany(
                            { serialNumber: { $in: serialsToAssign } },
                            { $set: { status: 'Assigned', assignedTo: user._id } }
                        );
                    }
                    if (canSyncSystem) {
                        const createdSystem = await syncLinkedSystemFromAllocation(allocation, req, {
                            systemIdHint: systemIdRaw,
                        });
                        if (createdSystem) {
                            warnings.push({
                                row: i + 2,
                                employeeCode: user.employeeId,
                                reason: `Created IT system ${createdSystem.systemId} from inventory-verified allocation`,
                            });
                        }
                    } else {
                        warnings.push({
                            row: i + 2,
                            employeeCode: user.employeeId,
                            reason: 'Allocation created without IT system (no inventory serials verified)',
                        });
                    }
                    updatedCount += 1;
                    continue;
                }

                const oldLean = allocation.toObject();
                const reqBody = { ...oldLean, ...enrichedFields };
                const updated = await applyAllocationUpdate(oldLean, reqBody, user);

                await syncLinkedSystemFromAllocation(updated, req, {
                    systemIdHint: systemIdRaw,
                    skipCreate: !canSyncSystem,
                });

                updatedCount += 1;
            } catch (rowErr) {
                skipped.push({
                    row: i + 2,
                    employeeCode: user.employeeId,
                    reason: rowErr.message || 'Update failed',
                });
            }
        }

        const reconcileResult = await reconcileOrphanAssignedSystems();
        const dedupeResult = await deduplicateDuplicateEmployeeRecords();

        const skipSummary = skipped.reduce((acc, s) => {
            acc[s.reason] = (acc[s.reason] || 0) + 1;
            return acc;
        }, {});

        const msg = `Import complete. ${updatedCount} allocation(s) updated, ${skipped.length} row(s) skipped.`;
        const assignedSystemsCount = await ITSystem.countDocuments({
            status: 'Assigned',
            assignedTo: { $ne: null },
        });
        const linkedAllocationsCount = await Allocation.countDocuments();

        res.json({
            message: msg,
            updated: updatedCount,
            skipped: skipped.length,
            blankRows,
            skippedDetails: skipped,
            skipSummary,
            warnings: warnings.slice(0, 50),
            reconcile: reconcileResult,
            dedupe: dedupeResult,
            stats: {
                allocationsInDb: linkedAllocationsCount,
                itSystemsAssignedWithEmployee: assignedSystemsCount,
            },
        });
    } catch (err) {
        console.error('--- API ERROR in POST /api/allocations/import: ---', err);
        res.status(500).json({
            message: 'Server error during file import. Please ensure the file is valid.',
            error: err.message,
        });
    }
});


// @route   POST /api/allocations/reconcile-inventory
// @desc    Sync inventory Assigned/Unassigned flags from allocation serial numbers
// @access  Private (Admin/Technician)
router.post('/reconcile-inventory', authorize('admin', 'technician'), async (req, res) => {
    try {
        const result = await reconcileInventoryFromAllocations();
        res.json({
            message: 'Inventory status synced with allocation records.',
            ...result,
        });
    } catch (err) {
        console.error('--- API ERROR in POST /api/allocations/reconcile-inventory: ---', err);
        res.status(500).json({ message: 'Inventory reconcile failed.', error: err.message });
    }
});

// @route   POST /api/allocations/deduplicate
// @desc    Remove duplicate users/allocations/IT systems (e.g. same name with Unassigned ghost)
// @access  Private (Admin/Technician)
router.post('/deduplicate', authorize('admin', 'technician'), async (req, res) => {
    try {
        const dedupeResult = await deduplicateDuplicateEmployeeRecords();
        const reconcileResult = await reconcileOrphanAssignedSystems();
        res.json({
            message: 'Duplicate employee records cleaned up.',
            dedupe: dedupeResult,
            reconcile: reconcileResult,
        });
    } catch (err) {
        console.error('--- API ERROR in POST /api/allocations/deduplicate: ---', err);
        res.status(500).json({ message: 'Deduplication failed.', error: err.message });
    }
});

// @route   POST /api/allocations/sync-systems
// @desc    Create or update IT Systems from all allocation records
// @access  Private (Admin/Technician)
router.post('/sync-systems', authorize('admin', 'technician'), async (req, res) => {
    try {
        const allocations = await Allocation.find().sort({ employeeName: 1 });
        let systemsCreated = 0;
        let systemsUpdated = 0;

        const inventoryMap = await buildInventorySerialMap();

        for (const alloc of allocations) {
            const hadSystem = await ITSystem.findOne({ allocation: alloc._id });
            const excelLike = {
                monitorSerialNo: alloc.monitorSerialNo,
                monitorSerialNo2: alloc.monitorSerialNo2,
                kbSerialNo: alloc.kbSerialNo,
                mouseSerialNo: alloc.mouseSerialNo,
                upsSerialNo: alloc.upsSerialNo,
                cpuSerialNo: alloc.cpuSerialNo,
                penTabSn: alloc.penTabSn,
                headphoneSn: alloc.headphoneSn,
                laptopSerialNo: alloc.laptopSerialNo,
            };
            const validation = validateAndEnrichAllocationFields(
                excelLike,
                alloc.user,
                inventoryMap
            );
            const canSync = validation.serialsValidated > 0;

            await syncLinkedSystemFromAllocation(alloc, req, { skipCreate: !canSync });
            const linked = await ITSystem.findOne({ allocation: alloc._id });
            if (!hadSystem && linked) systemsCreated += 1;
            else if (hadSystem || linked) systemsUpdated += 1;
        }

        const reconcileResult = await reconcileOrphanAssignedSystems();
        const dedupeResult = await deduplicateDuplicateEmployeeRecords();
        const assignedWithEmployee = await ITSystem.countDocuments({
            status: 'Assigned',
            assignedTo: { $ne: null },
        });

        res.json({
            message: `Synchronized ${allocations.length} allocation(s) with IT Systems (${systemsCreated} created, ${systemsUpdated} updated).`,
            allocationsProcessed: allocations.length,
            systemsCreated,
            systemsUpdated,
            reconcile: reconcileResult,
            dedupe: dedupeResult,
            itSystemsAssignedWithEmployee: assignedWithEmployee,
        });
    } catch (err) {
        console.error('--- API ERROR in POST /api/allocations/sync-systems: ---', err);
        res.status(500).json({ message: 'Failed to sync IT systems from allocations.', error: err.message });
    }
});

const deleteAllocationRecord = async (allocationId) => {
    const allocation = await Allocation.findById(allocationId);
    if (!allocation) return null;

    const serialsToUnassign = getSerialNumbers(allocation);

    if (serialsToUnassign.length > 0) {
        await InventoryItem.updateMany(
            { serialNumber: { $in: serialsToUnassign } },
            { $set: { status: 'Unassigned' }, $unset: { assignedTo: '' } }
        );
    }

    await unlinkSystemOnAllocationDelete(allocation);

    await Allocation.findByIdAndDelete(allocationId);
    return allocation;
};

// @route   POST /api/allocations/bulk-delete
// @desc    Delete multiple allocations (does not delete users)
// @access  Private (Admin/Technician)
router.post('/bulk-delete', authorize('admin', 'technician'), async (req, res) => {
    const { ids } = req.body;
    if (!ids || !Array.isArray(ids) || ids.length === 0) {
        return res.status(400).json({ message: 'Allocation IDs must be provided as a non-empty array.' });
    }

    try {
        let deletedCount = 0;
        const notFound = [];

        for (const id of ids) {
            const deleted = await deleteAllocationRecord(id);
            if (deleted) deletedCount += 1;
            else notFound.push(id);
        }

        res.json({
            message: `${deletedCount} allocation(s) deleted. User accounts were not affected.`,
            deletedCount,
            notFoundCount: notFound.length,
        });
    } catch (err) {
        console.error('--- API ERROR in POST /api/allocations/bulk-delete: ---', err);
        res.status(500).json({ message: 'Server error during bulk delete.', error: err.message });
    }
});

// @route   PUT /api/allocations/bulk-update
// @desc    Update a field on multiple allocations
// @access  Private (Admin/Technician)
router.put('/bulk-update', authorize('admin', 'technician'), async (req, res) => {
    const { ids, field, value } = req.body;
    const allowedBulkFields = ['seatNo', 'remark', 'role'];

    if (!allowedBulkFields.includes(field)) {
        return res.status(400).json({ message: `Bulk update for field '${field}' is not allowed.` });
    }
    if (!ids || !Array.isArray(ids) || ids.length === 0) {
        return res.status(400).json({ message: 'Allocation IDs must be provided as a non-empty array.' });
    }

    try {
        const result = await Allocation.updateMany(
            { _id: { $in: ids } },
            { $set: { [field]: value } }
        );

        const updatedAllocations = await Allocation.find({ _id: { $in: ids } });
        await Promise.all(
            updatedAllocations.map((alloc) => syncLinkedSystemFromAllocation(alloc, null))
        );

        res.json({
            message: `${result.modifiedCount} allocation(s) updated successfully.`,
            modifiedCount: result.modifiedCount,
        });
    } catch (err) {
        console.error('--- API ERROR in PUT /api/allocations/bulk-update: ---', err);
        res.status(500).json({ message: 'Server error during bulk update.', error: err.message });
    }
});

// @route   PUT /api/allocations/:id
// @desc    Update an existing allocation record
// @access  Private (Admin/Technician)
router.put('/:id', authorize('admin', 'technician'), async (req, res) => {
    try {
        const { employeeId } = req.body;
        const [oldAllocation, user] = await Promise.all([
            Allocation.findById(req.params.id).lean(),
            User.findOne({ employeeId })
        ]);

        if (!oldAllocation) {
            return res.status(404).json({ msg: 'Allocation not found' });
        }
        if (!user) {
            return res.status(404).json({ msg: 'User not found for given Employee ID' });
        }

        const updatedAllocation = await applyAllocationUpdate(oldAllocation, req.body, user);

        await syncLinkedSystemFromAllocation(updatedAllocation, req);
        
        res.json(updatedAllocation);
    } catch (err) {
        console.error('--- 🚨 API ERROR in PUT /api/allocations/:id: ---', err);
        res.status(500).json({ message: 'Server Error updating allocation.', error: err.message });
    }
});


// @route   DELETE /api/allocations/:id
// @desc    Delete an allocation and unassign associated inventory
// @access  Private (Admin/Technician)
router.delete('/:id', authorize('admin', 'technician'), async (req, res) => {
  try {
    const allocation = await deleteAllocationRecord(req.params.id);
    if (!allocation) {
      return res.status(404).json({ message: 'Allocation not found' });
    }
    res.json({
      message: 'Allocation deleted. Equipment returned to inventory. User account was not deleted.',
    });
  } catch (err) {
    console.error('Error deleting allocation and resetting inventory:', err);
    res.status(500).json({ message: 'Server error' });
  }
});


// @route   GET /api/allocations/my-assets
// @desc    Get the logged-in user's allocated assets
// @access  Private (All authenticated users)
router.get('/my-assets', async (req, res) => {
    try {
        const user = await User.findById(req.user.id);
        if (!user) return res.status(404).json({ msg: 'User not found' });

        const allocation = await Allocation.findOne({ user: user._id });
        if (!allocation) {
            return res.json({}); // Not an error, just no assets allocated
        }
        res.json(allocation);
    } catch (err) {
        console.error('Error fetching my-assets:', err);
        res.status(500).json({ msg: 'Server error' });
    }
});


// @route   GET /api/allocations/user/:userId
// @desc    Get all assets for a specific user from their flat allocation document
// @access  Private (Admin/Technician)
router.get('/user/:userId', authorize('admin', 'technician'), async (req, res) => {
    try {
        const allocation = await Allocation.findOne({ user: req.params.userId });

        if (!allocation) {
            return res.json([]);
        }
        
        const allocatedAssets = [];
        
        if (allocation.monitorMake) allocatedAssets.push({ _id: 'monitor', componentId: { name: allocation.monitorMake, serialNumber: allocation.monitorSerialNo } });
        if (allocation.monitorMake2) allocatedAssets.push({ _id: 'monitor2', componentId: { name: allocation.monitorMake2, serialNumber: allocation.monitorSerialNo2 } });
        if (allocation.keyboardMake) allocatedAssets.push({ _id: 'keyboard', componentId: { name: allocation.keyboardMake, serialNumber: allocation.kbSerialNo } });
        if (allocation.mouseMake) allocatedAssets.push({ _id: 'mouse', componentId: { name: allocation.mouseMake, serialNumber: allocation.mouseSerialNo } });
        if (allocation.cpuBox) allocatedAssets.push({ _id: 'cpu', componentId: { name: allocation.cpuBox, serialNumber: allocation.cpuSerialNo } });
        if (allocation.upsMake) allocatedAssets.push({ _id: 'ups', componentId: { name: allocation.upsMake, serialNumber: allocation.upsSerialNo } });
        if (allocation.penTabMake) allocatedAssets.push({ _id: 'pentab', componentId: { name: allocation.penTabMake, serialNumber: allocation.penTabSn } });
        if (allocation.headphoneMake) allocatedAssets.push({ _id: 'headphone', componentId: { name: allocation.headphoneMake, serialNumber: allocation.headphoneSn } });
        if (allocation.laptopMake) allocatedAssets.push({ _id: 'laptop', componentId: { name: allocation.laptopMake, serialNumber: allocation.laptopSerialNo } });

        res.json(allocatedAssets);

    } catch (err) {
        console.error("Error in GET /api/allocations/user/:userId :", err.message);
        res.status(500).json({ msg: 'Server Error' });
    }
});

module.exports = router;