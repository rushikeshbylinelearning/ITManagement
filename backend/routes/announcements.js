const express = require('express');
const router = express.Router();
const Announcement = require('../models/Announcement');
const { auth, adminOrManager } = require('../middleware');
const { asyncHandler } = require('../utils');

router.get('/', auth, asyncHandler(async (req, res) => {
  const { isActive = true, showOnDashboard } = req.query;
  
  const query = {};
  if (isActive !== undefined) query.isActive = isActive === 'true';
  if (showOnDashboard !== undefined) query.showOnDashboard = showOnDashboard === 'true';
  
  // Filter by target audience and date
  const now = new Date();
  query.$or = [
    { endDate: { $exists: false } },
    { endDate: { $gte: now } },
  ];
  
  const announcements = await Announcement.find(query)
    .populate('createdBy', 'name')
    .sort({ isPinned: -1, priority: -1, createdAt: -1 })
    .lean();
  
  res.json({ success: true, announcements });
}));

router.post('/', auth, adminOrManager, asyncHandler(async (req, res) => {
  const announcement = new Announcement({ ...req.body, createdBy: req.user._id });
  await announcement.save();
  
  // Emit Socket.io event
  if (req.io) {
    req.io.emit('announcement:created', { announcement });
  }
  
  res.status(201).json({ success: true, msg: 'Announcement created successfully', announcement });
}));

router.put('/:id', auth, adminOrManager, asyncHandler(async (req, res) => {
  const announcement = await Announcement.findByIdAndUpdate(
    req.params.id,
    { ...req.body, updatedBy: req.user._id },
    { new: true, runValidators: true }
  );
  if (!announcement) return res.status(404).json({ success: false, msg: 'Announcement not found' });
  res.json({ success: true, msg: 'Announcement updated successfully', announcement });
}));

router.delete('/:id', auth, adminOrManager, asyncHandler(async (req, res) => {
  const announcement = await Announcement.findByIdAndDelete(req.params.id);
  if (!announcement) return res.status(404).json({ success: false, msg: 'Announcement not found' });
  res.json({ success: true, msg: 'Announcement deleted successfully' });
}));

router.post('/:id/acknowledge', auth, asyncHandler(async (req, res) => {
  const announcement = await Announcement.findById(req.params.id);
  if (!announcement) return res.status(404).json({ success: false, msg: 'Announcement not found' });
  
  // Check if already acknowledged
  const alreadyAcknowledged = announcement.acknowledgedBy.some(
    (ack) => ack.user.toString() === req.user._id.toString()
  );
  
  if (!alreadyAcknowledged) {
    announcement.acknowledgedBy.push({ user: req.user._id });
    await announcement.save();
  }
  
  res.json({ success: true, msg: 'Announcement acknowledged' });
}));

module.exports = router;
