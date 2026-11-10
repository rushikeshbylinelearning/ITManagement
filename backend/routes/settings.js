const express = require('express');
const router = express.Router();
const DeviceType = require('../models/DeviceType');
const Asset = require('../models/Asset');
const { auth, requireRoleLevel, requireRole } = require('../middleware');
const { asyncHandler } = require('../utils');

/**
 * Settings routes
 * Base path: /api/settings
 */

// ============================================================
// Device Type Management Routes
// ============================================================

/**
 * @route   GET /api/settings/device-types
 * @desc    Get all active device types sorted by sortOrder
 * @access  Private (authenticated users)
 */
router.get('/device-types', auth, asyncHandler(async (req, res) => {
  console.log(`[GET /device-types] User: ${req.user?.email || 'unknown'}, IP: ${req.ip}`);
  
  try {
    const deviceTypes = await DeviceType.getActiveTypes();
    console.log(`[GET /device-types] Returning ${deviceTypes.length} device types`);
    
    res.json({
      success: true,
      deviceTypes,
    });
  } catch (error) {
    console.error(`[GET /device-types] Database error:`, error);
    throw error; // Re-throw to be handled by asyncHandler
  }
}));

/**
 * @route   POST /api/settings/device-types
 * @desc    Create new device type
 * @access  Private (admin+ only)
 */
router.post('/device-types', auth, requireRoleLevel(4), asyncHandler(async (req, res) => {
  const { name, description, icon, sortOrder } = req.body;
  
  // Validate required fields
  if (!name) {
    return res.status(400).json({
      success: false,
      msg: 'Device type name is required',
    });
  }
  
  const deviceType = new DeviceType({
    name,
    description,
    icon,
    sortOrder: sortOrder || 0,
    isActive: true,
  });
  
  await deviceType.save();
  
  res.status(201).json({
    success: true,
    msg: 'Device type created successfully',
    deviceType,
  });
}));

/**
 * @route   PUT /api/settings/device-types/reorder
 * @desc    Bulk update sortOrder for device types
 * @access  Private (admin+ only)
 */
router.put('/device-types/reorder', auth, requireRoleLevel(4), asyncHandler(async (req, res) => {
  const { items } = req.body;
  
  if (!items || !Array.isArray(items)) {
    return res.status(400).json({
      success: false,
      msg: 'Items array is required',
    });
  }
  
  // Bulk update sortOrder
  const bulkOps = items.map((item) => ({
    updateOne: {
      filter: { _id: item.id },
      update: { sortOrder: item.sortOrder },
    },
  }));
  
  await DeviceType.bulkWrite(bulkOps);
  
  res.json({
    success: true,
    msg: 'Device types reordered successfully',
  });
}));

/**
 * @route   PUT /api/settings/device-types/:id
 * @desc    Update device type
 * @access  Private (admin+ only)
 */
router.put('/device-types/:id', auth, requireRoleLevel(4), asyncHandler(async (req, res) => {
  const deviceType = await DeviceType.findById(req.params.id);
  
  if (!deviceType) {
    return res.status(404).json({
      success: false,
      msg: 'Device type not found',
    });
  }
  
  // Update allowed fields
  const allowedUpdates = ['name', 'description', 'icon', 'isActive', 'sortOrder'];
  allowedUpdates.forEach((field) => {
    if (req.body[field] !== undefined) {
      deviceType[field] = req.body[field];
    }
  });
  
  await deviceType.save();
  
  res.json({
    success: true,
    msg: 'Device type updated successfully',
    deviceType,
  });
}));

/**
 * @route   DELETE /api/settings/device-types/:id
 * @desc    Delete device type (soft delete if referenced by assets, hard delete otherwise)
 * @access  Private (admin+ only)
 */
router.delete('/device-types/:id', auth, requireRoleLevel(4), asyncHandler(async (req, res) => {
  const deviceType = await DeviceType.findById(req.params.id);
  
  if (!deviceType) {
    return res.status(404).json({
      success: false,
      msg: 'Device type not found',
    });
  }
  
  // Check if any assets reference this device type
  const referencedAssetCount = await Asset.countDocuments({ deviceTypeRef: req.params.id });
  
  if (referencedAssetCount > 0) {
    // Soft delete: set isActive to false
    deviceType.isActive = false;
    await deviceType.save();
    
    res.json({
      success: true,
      msg: `Device type deactivated (${referencedAssetCount} assets reference it)`,
      softDelete: true,
      deviceType,
    });
  } else {
    // Hard delete: remove from database
    await deviceType.deleteOne();
    
    res.json({
      success: true,
      msg: 'Device type deleted successfully',
      softDelete: false,
    });
  }
}));

/**
 * @route   PATCH /api/settings/device-types/:id/toggle
 * @desc    Toggle isActive status of device type
 * @access  Private (admin+ only)
 */
router.patch('/device-types/:id/toggle', auth, requireRoleLevel(4), asyncHandler(async (req, res) => {
  const deviceType = await DeviceType.findById(req.params.id);
  
  if (!deviceType) {
    return res.status(404).json({
      success: false,
      msg: 'Device type not found',
    });
  }
  
  deviceType.isActive = !deviceType.isActive;
  await deviceType.save();
  
  res.json({
    success: true,
    msg: `Device type ${deviceType.isActive ? 'activated' : 'deactivated'} successfully`,
    deviceType,
  });
}));

// ============================================================
// General Settings Routes
// ============================================================

/**
 * @route   GET /api/settings/general
 * @desc    Get general application settings
 * @access  Private (admin+ only)
 */
router.get('/general', auth, requireRoleLevel(4), asyncHandler(async (req, res) => {
  // Placeholder: return hardcoded settings
  // In future, this can be stored in a GeneralSettings model
  const settings = {
    appName: 'Byline IT Management',
    version: '2.0.0',
    maintenanceMode: false,
  };
  
  res.json({
    success: true,
    settings,
  });
}));

/**
 * @route   PUT /api/settings/general
 * @desc    Update general application settings
 * @access  Private (super_admin only)
 */
router.put('/general', auth, requireRole('super_admin'), asyncHandler(async (req, res) => {
  // Placeholder: no-op for now
  // In future, this can update a GeneralSettings singleton document
  
  res.json({
    success: true,
    msg: 'General settings updated successfully (placeholder)',
    settings: req.body,
  });
}));

module.exports = router;
