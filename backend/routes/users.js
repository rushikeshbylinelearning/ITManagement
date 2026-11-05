const express = require('express');
const router = express.Router();
const User = require('../models/User');
const { auth, adminOnly, adminOrManager, isStaff, idsMatch } = require('../middleware');
const { validatePagination, asyncHandler, buildSort } = require('../utils');

/**
 * User management routes
 * Base path: /api/users
 */

// Get all users
router.get('/', auth, adminOrManager, asyncHandler(async (req, res) => {
  const { page = 1, limit = 10, role, isActive, search, sortBy, sortOrder } = req.query;
  const { page: validPage, limit: validLimit } = validatePagination(page, limit);
  
  const query = {};
  if (role) query.role = role;
  if (isActive !== undefined) query.isActive = isActive === 'true';
  
  if (search) {
    query.$or = [
      { name: { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } },
      { referenceCode: { $regex: search, $options: 'i' } },
      { employeeId: { $regex: search, $options: 'i' } },
    ];
  }
  
  const skip = (validPage - 1) * validLimit;
  
  const [users, total] = await Promise.all([
    User.find(query)
      .select('-password')
      .sort(buildSort(sortBy, sortOrder, ['createdAt', 'name', 'email', 'role', 'department']))
      .skip(skip)
      .limit(validLimit)
      .lean(),
    User.countDocuments(query),
  ]);
  
  res.json({
    success: true,
    users,
    pagination: {
      total,
      page: validPage,
      limit: validLimit,
      pages: Math.ceil(total / validLimit),
    },
  });
}));

// Get user by ID
router.get('/:id', auth, asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id).select('-password');
  
  if (!user) {
    return res.status(404).json({ success: false, msg: 'User not found' });
  }

  if (!isStaff(req.user) && !idsMatch(req.user._id, user._id)) {
    return res.status(403).json({
      success: false,
      msg: 'Access denied. You can only view your own profile.',
    });
  }
  
  res.json({ success: true, user });
}));

// Update user (admin only)
router.put('/:id', auth, adminOnly, asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  
  if (!user) {
    return res.status(404).json({ success: false, msg: 'User not found' });
  }
  
  // Only super_admin can assign super_admin role
  if (req.body.role === 'super_admin' && req.user.role !== 'super_admin') {
    return res.status(403).json({ 
      success: false, 
      msg: 'Only super admins can assign the super admin role' 
    });
  }
  
  const allowedUpdates = ['name', 'email', 'role', 'department', 'phone', 'employeeId', 'shift', 'isActive'];
  
  allowedUpdates.forEach((field) => {
    if (req.body[field] !== undefined) {
      user[field] = req.body[field];
    }
  });
  
  await user.save();
  
  res.json({ success: true, msg: 'User updated successfully', user });
}));

// Delete user
router.delete('/:id', auth, adminOnly, asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  
  if (!user) {
    return res.status(404).json({ success: false, msg: 'User not found' });
  }
  
  await user.deleteOne();
  
  res.json({ success: true, msg: 'User deleted successfully' });
}));

module.exports = router;
