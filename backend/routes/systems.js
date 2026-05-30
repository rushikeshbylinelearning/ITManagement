const express = require('express');
const path = require('path');
const fs = require('fs');
const { Parser } = require('json2csv');
const router = express.Router();
const ITSystem = require('../models/ITSystem');
const User = require('../models/User');
const Allocation = require('../models/Allocation');
const { protect, authorize } = require('../middleware/auth');
const { getNextSystemId, parseSystemNumber, syncCounterFromExisting } = require('../services/systemIdService');
const { generateQrForSystem } = require('../services/qrCodeService');
const systemAudit = require('../services/systemAuditService');
const {
  createManualHistory,
  updateManualHistory,
  deleteManualHistory,
  getFullHistory,
  rebuildTimeline,
} = require('../services/systemAllocationHistoryService');
const { runSystemsMigration } = require('../scripts/migrateSystems');

const SPEC_FIELDS = ['cpuBox', 'processor', 'gpu', 'ram', 'storage'];
const PERIPHERAL_FIELDS = [
  'monitorMake', 'monitorSerialNo', 'monitorMake2', 'monitorSerialNo2',
  'keyboardMake', 'kbSerialNo', 'mouseMake', 'mouseSerialNo',
  'upsMake', 'upsSerialNo', 'penTabMake', 'penTabSn',
  'headphoneMake', 'headphoneSn', 'laptopMake', 'laptopSerialNo',
];

router.use(protect);

// GET /api/systems/meta/assignees — user list for filters/forms
router.get('/meta/assignees', authorize('admin', 'technician'), async (req, res) => {
  try {
    const users = await User.find().select('name email employeeId').sort({ name: 1 }).lean();
    res.json(users);
  } catch (err) {
    res.status(500).json({ message: 'Could not load users.' });
  }
});

function buildWarrantyState(system) {
  if (!system.warrantyExpiry) return 'unknown';
  const now = new Date();
  const expiry = new Date(system.warrantyExpiry);
  if (expiry < now) return 'expired';
  const daysLeft = (expiry - now) / (1000 * 60 * 60 * 24);
  if (daysLeft <= 90) return 'expiring_soon';
  return 'active';
}

function populateSystemQuery(query) {
  return query
    .populate('assignedTo', 'name email employeeId seatNumber domain')
    .populate('createdBy', 'name email')
    .populate('allocation');
}

// GET /api/systems — list with search, filters, pagination
router.get('/', authorize('admin', 'technician'), async (req, res) => {
  try {
    const {
      page = 1,
      limit = 25,
      search,
      status,
      department,
      assetType,
      warrantyState,
      assignedTo,
    } = req.query;

    const filter = {};
    if (status) {
        filter.status = status;
        if (status === 'Assigned') {
            filter.assignedTo = { $ne: null };
        }
    }
    if (department) filter.department = new RegExp(department, 'i');
    if (assetType) filter.assetType = assetType;
    if (assignedTo) filter.assignedTo = assignedTo;

    if (search && search.trim()) {
      const term = search.trim();
      const userMatches = await User.find({
        $or: [
          { name: new RegExp(term, 'i') },
          { employeeId: new RegExp(term, 'i') },
          { email: new RegExp(term, 'i') },
        ],
      }).select('_id');
      const userIds = userMatches.map((u) => u._id);

      filter.$or = [
        { systemId: new RegExp(term, 'i') },
        { primarySerialNumber: new RegExp(term, 'i') },
        { 'specifications.cpuBox': new RegExp(term, 'i') },
        { 'peripherals.laptopSerialNo': new RegExp(term, 'i') },
        { 'peripherals.cpuSerialNo': new RegExp(term, 'i') },
        ...(userIds.length ? [{ assignedTo: { $in: userIds } }] : []),
      ];
    }

    const pageNum = Math.max(1, parseInt(page, 10));
    const limitNum = Math.min(2000, Math.max(1, parseInt(limit, 10)));
    const skip = (pageNum - 1) * limitNum;

    let systems = await populateSystemQuery(
      ITSystem.find(filter).sort({ systemId: 1 }).skip(skip).limit(limitNum)
    ).lean();

    if (warrantyState) {
      systems = systems.filter((s) => buildWarrantyState(s) === warrantyState);
    }

    const total = await ITSystem.countDocuments(filter);

    res.json({
      systems,
      pagination: { page: pageNum, limit: limitNum, total, pages: Math.ceil(total / limitNum) },
    });
  } catch (err) {
    console.error('GET /api/systems error:', err);
    res.status(500).json({ message: 'Server error fetching systems.' });
  }
});

// GET /api/systems/export
router.get('/export', authorize('admin', 'technician'), async (req, res) => {
  try {
    const systems = await populateSystemQuery(ITSystem.find().sort({ systemId: 1 })).lean();
    const rows = systems.map((s) => ({
      systemId: s.systemId,
      assetType: s.assetType,
      status: s.status,
      primarySerialNumber: s.primarySerialNumber || '',
      assignee: s.assignedTo?.name || '',
      employeeId: s.assignedTo?.employeeId || '',
      department: s.department || '',
      location: s.location || '',
      processor: s.specifications?.processor || '',
      ram: s.specifications?.ram || '',
      storage: s.specifications?.storage || '',
      warrantyExpiry: s.warrantyExpiry ? new Date(s.warrantyExpiry).toISOString().split('T')[0] : '',
      createdAt: s.createdAt,
    }));
    const parser = new Parser();
    res.header('Content-Type', 'text/csv');
    res.attachment('it-systems-export.csv');
    res.send(parser.parse(rows));
  } catch (err) {
    console.error('GET /api/systems/export error:', err);
    res.status(500).json({ message: 'Export failed.' });
  }
});

// POST /api/systems/migrate — backfill from allocations
router.post('/migrate', authorize('admin'), async (req, res) => {
  try {
    const result = await runSystemsMigration(req.user);
    res.json(result);
  } catch (err) {
    console.error('POST /api/systems/migrate error:', err);
    res.status(500).json({ message: err.message || 'Migration failed.' });
  }
});

// GET /api/systems/by-code/:code — lookup by BYL-System-N
router.get('/by-code/:code', async (req, res) => {
  try {
    const code = req.params.code.trim();
    const system = await populateSystemQuery(ITSystem.findOne({ systemId: new RegExp(`^${code}$`, 'i') }));
    if (!system) return res.status(404).json({ message: 'System not found.' });
    const timeline = await systemAudit.getTimeline(system._id, { limit: 100 });
    res.json({ system, timeline: timeline.events, warrantyState: buildWarrantyState(system) });
  } catch (err) {
    console.error('GET /api/systems/by-code error:', err);
    res.status(500).json({ message: 'Server error.' });
  }
});

// GET /api/systems/:id
router.get('/:id', async (req, res) => {
  try {
    const system = await populateSystemQuery(ITSystem.findById(req.params.id));
    if (!system) return res.status(404).json({ message: 'System not found.' });
    res.json({ system, warrantyState: buildWarrantyState(system) });
  } catch (err) {
    console.error('GET /api/systems/:id error:', err);
    res.status(500).json({ message: 'Server error.' });
  }
});

// GET /api/systems/:id/history
router.get('/:id/history', async (req, res) => {
  try {
    const result = await getFullHistory(req.params.id);
    if (result.status !== 200) return res.status(result.status).json(result.body);
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.max(1, Number(req.query.limit || 50));
    const skip = (page - 1) * limit;
    const paged = result.body.timeline.slice(skip, skip + limit);
    res.json({
      events: paged,
      total: result.body.timeline.length,
      page,
      pages: Math.ceil(result.body.timeline.length / limit),
    });
  } catch (err) {
    console.error('GET history error:', err);
    res.status(500).json({ message: 'Server error.' });
  }
});

// GET /api/systems/:id/full-history
router.get('/:id/full-history', authorize('admin', 'technician'), async (req, res) => {
  try {
    const result = await getFullHistory(req.params.id);
    res.status(result.status).json(result.body);
  } catch (err) {
    console.error('GET full history error:', err);
    res.status(500).json({ message: 'Server error.' });
  }
});

// POST /api/systems/:id/manual-history
router.post('/:id/manual-history', authorize('admin'), async (req, res) => {
  try {
    console.log('POST /api/systems/:id/manual-history payload:', {
      systemId: req.params.id,
      body: req.body,
      userId: req.user?._id,
    });
    const result = await createManualHistory({
      systemId: req.params.id,
      payload: req.body,
      reqUser: req.user,
    });
    console.log('POST /api/systems/:id/manual-history result:', result);
    res.status(result.status).json(result.body);
  } catch (err) {
    console.error('POST manual history error:', err);
    res.status(500).json({ message: 'Could not create manual history entry.' });
  }
});

// PUT /api/systems/history/:historyId
router.put('/history/:historyId', authorize('admin'), async (req, res) => {
  try {
    const result = await updateManualHistory({
      historyId: req.params.historyId,
      payload: req.body,
      reqUser: req.user,
    });
    res.status(result.status).json(result.body);
  } catch (err) {
    console.error('PUT manual history error:', err);
    res.status(500).json({ message: 'Could not update manual history entry.' });
  }
});

// DELETE /api/systems/history/:historyId
router.delete('/history/:historyId', authorize('admin'), async (req, res) => {
  try {
    const result = await deleteManualHistory({
      historyId: req.params.historyId,
      reqUser: req.user,
    });
    res.status(result.status).json(result.body);
  } catch (err) {
    console.error('DELETE manual history error:', err);
    res.status(500).json({ message: 'Could not delete manual history entry.' });
  }
});

// POST /api/systems/:id/rebuild-timeline
router.post('/:id/rebuild-timeline', authorize('admin'), async (req, res) => {
  try {
    const result = await rebuildTimeline(req.params.id, req.user);
    res.status(result.status).json(result.body);
  } catch (err) {
    console.error('POST rebuild timeline error:', err);
    res.status(500).json({ message: 'Could not rebuild timeline.' });
  }
});

// GET /api/systems/:id/qr — serve QR image
router.get('/:id/qr', async (req, res) => {
  try {
    const system = await ITSystem.findById(req.params.id);
    if (!system) return res.status(404).json({ message: 'System not found.' });
    if (!system.qrCode?.filePath || !fs.existsSync(system.qrCode.filePath)) {
      const qr = await generateQrForSystem(system);
      system.qrCode = {
        filePath: qr.filePath,
        detailUrl: qr.detailUrl,
        generatedAt: qr.generatedAt,
      };
      await system.save();
    }
    res.sendFile(path.resolve(system.qrCode.filePath));
  } catch (err) {
    console.error('GET QR error:', err);
    res.status(500).json({ message: 'Could not retrieve QR code.' });
  }
});

// POST /api/systems/:id/qr/regenerate
router.post('/:id/qr/regenerate', authorize('admin', 'technician'), async (req, res) => {
  try {
    const system = await ITSystem.findById(req.params.id);
    if (!system) return res.status(404).json({ message: 'System not found.' });

    const qr = await generateQrForSystem(system);
    system.qrCode = {
      filePath: qr.filePath,
      detailUrl: qr.detailUrl,
      generatedAt: qr.generatedAt,
    };
    await system.save();

    await systemAudit.logEvent({
      system,
      eventType: 'qr_regenerated',
      title: 'QR Code Regenerated',
      description: 'Asset QR code was regenerated.',
      metadata: { detailUrl: qr.detailUrl },
      ...systemAudit.actorFromReq(req),
    });

    res.json({
      system,
      qrUrl: `/api/systems/${system._id}/qr`,
      detailUrl: qr.detailUrl,
    });
  } catch (err) {
    console.error('POST regenerate QR error:', err);
    res.status(500).json({ message: 'Could not regenerate QR code.' });
  }
});

// POST /api/systems
router.post('/', authorize('admin', 'technician'), async (req, res) => {
  try {
    const systemId = await getNextSystemId();
    const body = { ...req.body, systemId, createdBy: req.user._id };

    if (body.assignedTo) {
      body.status = body.status || 'Assigned';
      body.assignmentStartDate = body.assignmentStartDate || new Date();
    }

    const system = new ITSystem(body);
    const qr = await generateQrForSystem(system);
    system.qrCode = {
      filePath: qr.filePath,
      detailUrl: qr.detailUrl,
      generatedAt: qr.generatedAt,
    };
    await system.save();

    await systemAudit.logSystemCreated(system, req, {
      specifications: system.specifications,
      peripherals: system.peripherals,
    });

    if (system.assignedTo) {
      const user = await User.findById(system.assignedTo);
      await systemAudit.logAssignmentChange(system, req, { newUser: user, action: 'assign' });
    }

    const populated = await populateSystemQuery(ITSystem.findById(system._id));
    res.status(201).json(populated);
  } catch (err) {
    console.error('POST /api/systems error:', err);
    res.status(500).json({ message: err.message || 'Could not create system.' });
  }
});

// PUT /api/systems/:id
router.put('/:id', authorize('admin', 'technician'), async (req, res) => {
  try {
    const existing = await ITSystem.findById(req.params.id);
    if (!existing) return res.status(404).json({ message: 'System not found.' });

    const updates = { ...req.body };
    delete updates.systemId;
    delete updates._id;
    delete updates.qrCode;

    const fieldChanges = [];

    if (updates.status && updates.status !== existing.status) {
      await systemAudit.logStatusChange(existing, req, {
        fromStatus: existing.status,
        toStatus: updates.status,
        reason: updates.statusChangeReason,
      });
    }

    if (updates.department !== undefined && updates.department !== existing.department) {
      fieldChanges.push({ type: 'department_change', from: existing.department, to: updates.department });
    }
    if (updates.location !== undefined && updates.location !== existing.location) {
      fieldChanges.push({ type: 'location_change', from: existing.location, to: updates.location });
    }

    for (const field of SPEC_FIELDS) {
      const from = existing.specifications?.[field];
      const to = updates.specifications?.[field];
      if (to !== undefined && to !== from) {
        fieldChanges.push({ type: 'specification_update', field, from, to });
      }
    }

    const prevAssignee = existing.assignedTo?.toString();
    const newAssignee = updates.assignedTo?.toString?.() || updates.assignedTo;

    if (newAssignee !== undefined && String(newAssignee || '') !== String(prevAssignee || '')) {
      const [prevUser, newUser] = await Promise.all([
        prevAssignee ? User.findById(prevAssignee) : null,
        newAssignee ? User.findById(newAssignee) : null,
      ]);

      let action = 'assign';
      if (prevAssignee && newAssignee) action = 'reassign';
      else if (!newAssignee) action = 'unassign';

      if (!newAssignee) {
        updates.status = updates.status || 'Available';
        updates.assignmentStartDate = null;
      } else {
        updates.status = updates.status || 'Assigned';
        updates.assignmentStartDate = updates.assignmentStartDate || new Date();
      }

      await systemAudit.logAssignmentChange(existing, req, { previousUser: prevUser, newUser, action });
    }

    if (fieldChanges.length) {
      await systemAudit.logFieldChanges(existing, req, fieldChanges);
    }

    Object.assign(existing, updates);
    await existing.save();

    const populated = await populateSystemQuery(ITSystem.findById(existing._id));
    res.json(populated);
  } catch (err) {
    console.error('PUT /api/systems/:id error:', err);
    res.status(500).json({ message: err.message || 'Could not update system.' });
  }
});

// POST /api/systems/:id/hardware-changes
router.post('/:id/hardware-changes', authorize('admin', 'technician'), async (req, res) => {
  try {
    const { component, previousValue, newValue, reason, specField, peripheralField } = req.body;
    if (!component) {
      return res.status(400).json({ message: 'Component name is required.' });
    }

    const system = await ITSystem.findById(req.params.id);
    if (!system) return res.status(404).json({ message: 'System not found.' });

    if (specField && SPEC_FIELDS.includes(specField)) {
      if (!system.specifications) system.specifications = {};
      system.specifications[specField] = newValue;
    }
    if (peripheralField && PERIPHERAL_FIELDS.includes(peripheralField)) {
      if (!system.peripherals) system.peripherals = {};
      system.peripherals[peripheralField] = newValue;
    }

    await system.save();
    await systemAudit.logHardwareChange(system, req, { component, previousValue, newValue, reason });

    const populated = await populateSystemQuery(ITSystem.findById(system._id));
    res.json(populated);
  } catch (err) {
    console.error('POST hardware-changes error:', err);
    res.status(500).json({ message: 'Could not log hardware change.' });
  }
});

module.exports = router;
