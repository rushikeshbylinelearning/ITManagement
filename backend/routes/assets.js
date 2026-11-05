const express = require('express');
const router = express.Router();
const Asset = require('../models/Asset');
const { auth, adminOrManager, isStaff, ownsResource } = require('../middleware');
const { validatePagination, asyncHandler } = require('../utils');
const qrCodeService = require('../services/qrCodeService');
const csvHelpers = require('../utils/csvHelpers');

/**
 * Asset routes
 * Base path: /api/assets
 */

/**
 * @route   GET /api/assets
 * @desc    Get all assets with filters and pagination
 * @access  Private
 */
router.get('/', auth, asyncHandler(async (req, res) => {
  const { page = 1, limit = 10, status, category, assignedTo, search, deviceType } = req.query;
  
  const { page: validPage, limit: validLimit } = validatePagination(page, limit);
  
  // Build query
  const query = {};
  
  if (status) query.status = status;
  if (category) query.category = category;
  if (deviceType) query.deviceTypeRef = deviceType;
  if (isStaff(req.user)) {
    if (assignedTo) query.assignedTo = assignedTo;
  } else {
    query.assignedTo = req.user._id;
  }
  
  if (search) {
    query.$or = [
      { assetId: { $regex: search, $options: 'i' } },
      { name: { $regex: search, $options: 'i' } },
      { serialNumber: { $regex: search, $options: 'i' } },
      { brand: { $regex: search, $options: 'i' } },
      { model: { $regex: search, $options: 'i' } },
    ];
  }
  
  const skip = (validPage - 1) * validLimit;
  
  const [assets, total] = await Promise.all([
    Asset.find(query)
      .populate('assignedTo', 'name email department')
      .populate('system', 'systemId name')
      .populate('deviceTypeRef', 'name icon')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(validLimit)
      .lean(),
    Asset.countDocuments(query),
  ]);
  
  res.json({
    success: true,
    assets,
    pagination: {
      total,
      page: validPage,
      limit: validLimit,
      pages: Math.ceil(total / validLimit),
    },
  });
}));

/**
 * @route   GET /api/assets/:id
 * @desc    Get asset by ID
 * @access  Private
 */
router.get('/:id', auth, asyncHandler(async (req, res) => {
  const asset = await Asset.findById(req.params.id)
    .populate('assignedTo', 'name email department phone')
    .populate('system', 'systemId name type status')
    .populate('createdBy', 'name')
    .populate('deviceTypeRef', 'name icon');
  
  if (!asset) {
    return res.status(404).json({
      success: false,
      msg: 'Asset not found',
    });
  }

  if (!isStaff(req.user) && !ownsResource(req.user, asset.assignedTo)) {
    return res.status(403).json({
      success: false,
      msg: 'Access denied. You can only view assets assigned to you.',
    });
  }
  
  res.json({
    success: true,
    asset,
  });
}));

/**
 * @route   POST /api/assets
 * @desc    Create new asset
 * @access  Private (Admin/Manager)
 */
router.post('/', auth, adminOrManager, asyncHandler(async (req, res) => {
  const assetData = {
    ...req.body,
    createdBy: req.user._id,
  };
  
  // Handle deviceType field (new way) if provided
  if (req.body.deviceType) {
    assetData.deviceTypeRef = req.body.deviceType;
  }
  
  const asset = new Asset(assetData);
  await asset.save();
  
  // Generate QR code if requested
  if (req.body.generateQR) {
    try {
      const qrData = await qrCodeService.generateAssetQRCode(asset);
      asset.qrCode = qrData.qrCode;
      asset.qrCodeData = qrData.qrCodeData;
      await asset.save();
    } catch (error) {
      console.error('QR generation failed:', error);
      // Continue without QR code
    }
  }
  
  await asset.populate('createdBy', 'name');
  await asset.populate('deviceTypeRef', 'name icon');
  
  res.status(201).json({
    success: true,
    msg: 'Asset created successfully',
    asset,
  });
}));

/**
 * @route   PUT /api/assets/:id
 * @desc    Update asset
 * @access  Private (Admin/Manager)
 */
router.put('/:id', auth, adminOrManager, asyncHandler(async (req, res) => {
  const asset = await Asset.findById(req.params.id);
  
  if (!asset) {
    return res.status(404).json({
      success: false,
      msg: 'Asset not found',
    });
  }
  
  // Update fields
  const allowedUpdates = [
    'name', 'category', 'type', 'brand', 'model', 'serialNumber',
    'specifications', 'status', 'condition', 'location',
    'purchaseDate', 'purchasePrice', 'vendor', 'warrantyExpiry',
    'notes', 'tags', 'lastMaintenanceDate', 'nextMaintenanceDate',
  ];
  
  allowedUpdates.forEach((field) => {
    if (req.body[field] !== undefined) {
      asset[field] = req.body[field];
    }
  });
  
  // Handle deviceType field (new way) if provided
  if (req.body.deviceType !== undefined) {
    asset.deviceTypeRef = req.body.deviceType;
  }
  
  await asset.save();
  await asset.populate('deviceTypeRef', 'name icon');
  
  res.json({
    success: true,
    msg: 'Asset updated successfully',
    asset,
  });
}));

/**
 * @route   DELETE /api/assets/:id
 * @desc    Delete asset
 * @access  Private (Admin/Manager)
 */
router.delete('/:id', auth, adminOrManager, asyncHandler(async (req, res) => {
  const asset = await Asset.findById(req.params.id);
  
  if (!asset) {
    return res.status(404).json({
      success: false,
      msg: 'Asset not found',
    });
  }
  
  // Delete QR code if exists
  if (asset.qrCode) {
    await qrCodeService.deleteQRCode(asset.qrCode);
  }
  
  await asset.deleteOne();
  
  res.json({
    success: true,
    msg: 'Asset deleted successfully',
  });
}));

/**
 * @route   POST /api/assets/:id/qr
 * @desc    Generate/regenerate QR code for asset
 * @access  Private (Admin/Manager)
 */
router.post('/:id/qr', auth, adminOrManager, asyncHandler(async (req, res) => {
  const asset = await Asset.findById(req.params.id);
  
  if (!asset) {
    return res.status(404).json({
      success: false,
      msg: 'Asset not found',
    });
  }
  
  // Delete old QR code if exists
  if (asset.qrCode) {
    await qrCodeService.deleteQRCode(asset.qrCode);
  }
  
  // Generate new QR code
  const qrData = await qrCodeService.generateAssetQRCode(asset);
  asset.qrCode = qrData.qrCode;
  asset.qrCodeData = qrData.qrCodeData;
  await asset.save();
  
  res.json({
    success: true,
    msg: 'QR code generated successfully',
    qrCode: asset.qrCode,
    qrCodeData: asset.qrCodeData,
  });
}));

/**
 * @route   GET /api/assets/export/csv
 * @desc    Export assets to CSV
 * @access  Private (Admin/Manager)
 */
router.get('/export/csv', auth, adminOrManager, asyncHandler(async (req, res) => {
  const assets = await Asset.find()
    .populate('assignedTo', 'name email')
    .populate('system', 'systemId name')
    .lean();
  
  const csv = csvHelpers.exportAssetsToCSV(assets);
  
  res.header('Content-Type', 'text/csv');
  res.header('Content-Disposition', 'attachment; filename=assets.csv');
  res.send(csv);
}));

/**
 * @route   GET /api/assets/statistics/summary
 * @desc    Get asset statistics
 * @access  Private
 */
router.get('/statistics/summary', auth, asyncHandler(async (req, res) => {
  const [
    total,
    byStatus,
    byCategory,
    byCondition,
  ] = await Promise.all([
    Asset.countDocuments(),
    Asset.aggregate([
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Asset.aggregate([
      { $group: { _id: '$category', count: { $sum: 1 } } },
    ]),
    Asset.aggregate([
      { $group: { _id: '$condition', count: { $sum: 1 } } },
    ]),
  ]);
  
  res.json({
    success: true,
    statistics: {
      total,
      byStatus: byStatus.reduce((acc, item) => {
        acc[item._id] = item.count;
        return acc;
      }, {}),
      byCategory: byCategory.reduce((acc, item) => {
        acc[item._id] = item.count;
        return acc;
      }, {}),
      byCondition: byCondition.reduce((acc, item) => {
        acc[item._id] = item.count;
        return acc;
      }, {}),
    },
  });
}));

module.exports = router;
