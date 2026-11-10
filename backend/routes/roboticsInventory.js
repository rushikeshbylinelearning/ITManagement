const express = require('express');
const router = express.Router();
const RoboticsInventory = require('../models/RoboticsInventory');
const { auth, adminOrManager } = require('../middleware');
const { validatePagination, asyncHandler, buildSort } = require('../utils');

router.get('/', auth, asyncHandler(async (req, res) => {
  const { page = 1, limit = 10, category, status, search, sortBy, sortOrder } = req.query;
  const { page: validPage, limit: validLimit } = validatePagination(page, limit);
  
  const query = {};
  if (category) query.category = category;
  if (status) query.status = status;
  if (search) {
    query.$or = [
      { itemCode: { $regex: search, $options: 'i' } },
      { name: { $regex: search, $options: 'i' } },
    ];
  }
  
  const skip = (validPage - 1) * validLimit;
  
  const [items, total] = await Promise.all([
    RoboticsInventory.find(query)
      .sort(buildSort(sortBy, sortOrder, ['createdAt', 'name', 'itemCode', 'category', 'status', 'quantity']))
      .skip(skip)
      .limit(validLimit)
      .lean(),
    RoboticsInventory.countDocuments(query),
  ]);
  
  res.json({ success: true, items, pagination: { total, page: validPage, limit: validLimit, pages: Math.ceil(total / validLimit) } });
}));

router.post('/', auth, adminOrManager, asyncHandler(async (req, res) => {
  const item = new RoboticsInventory({ ...req.body, createdBy: req.user._id });
  await item.save();
  res.status(201).json({ success: true, msg: 'Robotics inventory item created successfully', item });
}));

router.put('/:id', auth, adminOrManager, asyncHandler(async (req, res) => {
  const item = await RoboticsInventory.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
  if (!item) return res.status(404).json({ success: false, msg: 'Item not found' });
  res.json({ success: true, msg: 'Item updated successfully', item });
}));

router.delete('/:id', auth, adminOrManager, asyncHandler(async (req, res) => {
  const item = await RoboticsInventory.findByIdAndDelete(req.params.id);
  if (!item) return res.status(404).json({ success: false, msg: 'Item not found' });
  res.json({ success: true, msg: 'Item deleted successfully' });
}));

module.exports = router;
