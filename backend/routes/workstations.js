const express = require('express');
const router = express.Router();
const { auth, adminOrManager, isStaff, ownsResource } = require('../middleware');
const { validatePagination, asyncHandler, buildSort } = require('../utils');
const workstationKitService = require('../services/workstationKitService');
const { exportCsv } = require('../services/allocationReportService');
const { AppError } = require('../utils/errorHandler');

const staffQuery = (req) => {
  const {
    status,
    type,
    assignedTo,
    location,
    category,
    search,
    employee,
    employeeCode,
    assetId,
    workstationId,
    serialNumber,
  } = req.query;
  const query = {};

  if (isStaff(req.user)) {
    if (assignedTo) query.assignedTo = assignedTo;
  } else {
    query.assignedTo = req.user._id;
  }

  if (status) query.status = status;
  if (type) query.type = type;
  if (location) query.location = { $regex: location, $options: 'i' };
  if (workstationId) {
    query.$or = [
      ...(query.$or || []),
      { workstationId: { $regex: workstationId, $options: 'i' } },
      { systemId: { $regex: workstationId, $options: 'i' } },
    ];
  }

  const text = search || employee || employeeCode || assetId || serialNumber || category;
  if (text) {
    query.$or = [
      { workstationId: { $regex: text, $options: 'i' } },
      { systemId: { $regex: text, $options: 'i' } },
      { name: { $regex: text, $options: 'i' } },
      { serialNumber: { $regex: text, $options: 'i' } },
      { location: { $regex: text, $options: 'i' } },
      { 'specifications.processor': { $regex: text, $options: 'i' } },
    ];
  }

  return query;
};

const assertCanView = (req, kit) => {
  if (isStaff(req.user) || ownsResource(req.user, kit.assignedTo)) return;
  throw new AppError('Access denied. You can only view workstations assigned to you.', 403);
};

router.get(
  '/',
  auth,
  asyncHandler(async (req, res) => {
    const { page = 1, limit = 12, sortBy, sortOrder } = req.query;
    const { page: validPage, limit: validLimit } = validatePagination(page, limit);
    const { workstations, total } = await workstationKitService.list({
      query: staffQuery(req),
      page: validPage,
      limit: validLimit,
      sort: buildSort(sortBy, sortOrder, [
        'createdAt',
        'name',
        'systemId',
        'workstationId',
        'status',
        'assignedDate',
      ]),
    });
    res.json({
      success: true,
      workstations,
      pagination: {
        total,
        page: validPage,
        limit: validLimit,
        pages: Math.ceil(total / validLimit),
      },
    });
  })
);

router.get(
  '/accessory-types',
  auth,
  asyncHandler(async (req, res) => {
    res.json({ success: true, types: workstationKitService.accessoryTypes() });
  })
);

router.get(
  '/accessories/stock',
  auth,
  adminOrManager,
  asyncHandler(async (req, res) => {
    const stock = await workstationKitService.accessoryStock();
    res.json({ success: true, ...stock });
  })
);

router.get(
  '/exceptions',
  auth,
  adminOrManager,
  asyncHandler(async (req, res) => {
    const workstations = await workstationKitService.exceptions();
    res.json({ success: true, workstations });
  })
);

router.get(
  '/report',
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
      'attachment; filename="workstation-allocations.csv"'
    );
    res.send(csv);
  })
);

router.get(
  '/assets/search',
  auth,
  adminOrManager,
  asyncHandler(async (req, res) => {
    const assets = await workstationKitService.searchAssets({
      search: req.query.q || req.query.search,
      excludeKitId: req.query.kitId,
    });
    res.json({ success: true, assets });
  })
);

router.get(
  '/:id',
  auth,
  asyncHandler(async (req, res) => {
    const details = await workstationKitService.getDetails(req.params.id, {
      includeHistory: isStaff(req.user),
    });
    assertCanView(req, details.workstation);
    if (!isStaff(req.user)) {
      details.software = details.software.map((item) => {
        const copy = { ...item };
        delete copy.licenceKeyLast4;
        return copy;
      });
      details.transactions = [];
    }
    res.json({ success: true, ...details });
  })
);

router.get(
  '/:id/checklist',
  auth,
  asyncHandler(async (req, res) => {
    const details = await workstationKitService.getDetails(req.params.id);
    assertCanView(req, details.workstation);
    res.json({
      success: true,
      checklist: workstationKitService.buildChecklist(
        details.workstation,
        details.software
      ),
      workstation: {
        workstationId: details.workstation.workstationId,
        systemId: details.workstation.systemId,
        name: details.workstation.name,
        assignedTo: details.workstation.assignedTo,
      },
    });
  })
);

router.post(
  '/',
  auth,
  adminOrManager,
  asyncHandler(async (req, res) => {
    const workstation = await workstationKitService.create(req.body, req.user._id);
    res.status(201).json({
      success: true,
      msg: 'Workstation kit created',
      workstation,
    });
  })
);

router.put(
  '/:id',
  auth,
  adminOrManager,
  asyncHandler(async (req, res) => {
    const workstation = await workstationKitService.update(req.params.id, req.body);
    res.json({ success: true, msg: 'Workstation updated', workstation });
  })
);

router.post(
  '/:id/qr',
  auth,
  adminOrManager,
  asyncHandler(async (req, res) => {
    const workstation = await workstationKitService.ensureQr(req.params.id);
    res.json({
      success: true,
      msg: 'Master QR generated',
      qrCode: workstation.qrCode,
      qrCodeData: workstation.qrCodeData,
      workstationId: workstation.workstationId,
    });
  })
);

router.post(
  '/:id/components',
  auth,
  adminOrManager,
  asyncHandler(async (req, res) => {
    const details = await workstationKitService.addComponent(
      req.params.id,
      req.body,
      req.user._id
    );
    res.json({ success: true, msg: 'Component added', ...details });
  })
);

router.patch(
  '/:id/components/:componentId',
  auth,
  adminOrManager,
  asyncHandler(async (req, res) => {
    const details = await workstationKitService.markComponent(
      req.params.id,
      req.params.componentId,
      req.body,
      req.user._id
    );
    res.json({ success: true, msg: 'Component updated', ...details });
  })
);

router.post(
  '/:id/components/:componentId/replace',
  auth,
  adminOrManager,
  asyncHandler(async (req, res) => {
    const details = await workstationKitService.replaceComponent(
      req.params.id,
      req.params.componentId,
      req.body,
      req.user._id
    );
    res.json({ success: true, msg: 'Component replaced', ...details });
  })
);

router.post(
  '/:id/accessories',
  auth,
  adminOrManager,
  asyncHandler(async (req, res) => {
    const details = await workstationKitService.addAccessory(
      req.params.id,
      req.body,
      req.user._id
    );
    res.json({ success: true, msg: 'Accessory added', ...details });
  })
);

router.patch(
  '/:id/accessories/:accessoryId',
  auth,
  adminOrManager,
  asyncHandler(async (req, res) => {
    const details = await workstationKitService.updateAccessoryQuantity(
      req.params.id,
      req.params.accessoryId,
      req.body.quantity,
      req.body.reason,
      req.user._id
    );
    res.json({ success: true, msg: 'Accessory quantity updated', ...details });
  })
);

router.post(
  '/:id/accessories/:accessoryId/return',
  auth,
  adminOrManager,
  asyncHandler(async (req, res) => {
    const details = await workstationKitService.returnAccessory(
      req.params.id,
      req.params.accessoryId,
      req.body,
      req.user._id
    );
    res.json({ success: true, msg: 'Accessory returned', ...details });
  })
);

router.post(
  '/:id/allocate',
  auth,
  adminOrManager,
  asyncHandler(async (req, res) => {
    const details = await workstationKitService.allocate(
      req.params.id,
      req.body,
      req.user._id
    );
    res.json({ success: true, msg: 'Workstation allocated', ...details });
  })
);

router.post(
  '/:id/transfer',
  auth,
  adminOrManager,
  asyncHandler(async (req, res) => {
    const details = await workstationKitService.transfer(
      req.params.id,
      req.body,
      req.user._id
    );
    res.json({ success: true, msg: 'Workstation transferred', ...details });
  })
);

router.post(
  '/:id/return',
  auth,
  adminOrManager,
  asyncHandler(async (req, res) => {
    const details = await workstationKitService.returnKit(
      req.params.id,
      req.body,
      req.user._id
    );
    res.json({ success: true, msg: 'Workstation returned', ...details });
  })
);

router.post(
  '/:id/acknowledge',
  auth,
  asyncHandler(async (req, res) => {
    const kit = await workstationKitService.getById(req.params.id);
    if (!isStaff(req.user) && !ownsResource(req.user, kit.assignedTo)) {
      throw new AppError('Access denied', 403);
    }
    const details = await workstationKitService.acknowledge(
      req.params.id,
      req.body,
      req.user._id
    );
    res.json({ success: true, msg: 'Allocation acknowledged', ...details });
  })
);

router.post(
  '/:id/software',
  auth,
  adminOrManager,
  asyncHandler(async (req, res) => {
    const software = await workstationKitService.associateSoftware(
      req.params.id,
      req.body,
      req.user._id
    );
    res.status(201).json({ success: true, msg: 'Software associated', software });
  })
);

router.delete(
  '/:id/software/:softwareId',
  auth,
  adminOrManager,
  asyncHandler(async (req, res) => {
    const details = await workstationKitService.removeSoftware(
      req.params.id,
      req.params.softwareId,
      req.user._id
    );
    res.json({ success: true, msg: 'Software removed', ...details });
  })
);

module.exports = router;
