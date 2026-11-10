const express = require('express');
const router = express.Router();
const ComponentType = require('../models/ComponentType');
const { auth, adminOnly } = require('../middleware');
const { asyncHandler } = require('../utils');

router.get('/', auth, asyncHandler(async (req, res) => {
  const types = await ComponentType.find({ isActive: true }).sort({ sortOrder: 1, name: 1 }).lean();
  res.json({ success: true, componentTypes: types });
}));

router.post('/', auth, adminOnly, asyncHandler(async (req, res) => {
  const type = new ComponentType({ ...req.body, createdBy: req.user._id });
  await type.save();
  res.status(201).json({ success: true, msg: 'Component type created successfully', componentType: type });
}));

router.put('/:id', auth, adminOnly, asyncHandler(async (req, res) => {
  const type = await ComponentType.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
  if (!type) return res.status(404).json({ success: false, msg: 'Component type not found' });
  res.json({ success: true, msg: 'Component type updated successfully', componentType: type });
}));

router.delete('/:id', auth, adminOnly, asyncHandler(async (req, res) => {
  const type = await ComponentType.findByIdAndDelete(req.params.id);
  if (!type) return res.status(404).json({ success: false, msg: 'Component type not found' });
  res.json({ success: true, msg: 'Component type deleted successfully' });
}));

module.exports = router;
