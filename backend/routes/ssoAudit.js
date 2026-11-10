const express = require('express');
const router = express.Router();
const SSOAuditEvent = require('../models/SSOAuditEvent');
const { auth, adminOnly } = require('../middleware');
const { validatePagination, asyncHandler } = require('../utils');

router.get('/', auth, adminOnly, asyncHandler(async (req, res) => {
  const { page = 1, limit = 20, eventType, success, ssoId } = req.query;
  const { page: validPage, limit: validLimit } = validatePagination(page, limit);
  
  const query = {};
  if (eventType) query.eventType = eventType;
  if (success !== undefined) query.success = success === 'true';
  if (ssoId) query.ssoId = ssoId;
  
  const skip = (validPage - 1) * validLimit;
  
  const [events, total] = await Promise.all([
    SSOAuditEvent.find(query).populate('user', 'name email').sort({ createdAt: -1 }).skip(skip).limit(validLimit).lean(),
    SSOAuditEvent.countDocuments(query),
  ]);
  
  res.json({ success: true, events, pagination: { total, page: validPage, limit: validLimit, pages: Math.ceil(total / validLimit) } });
}));

module.exports = router;
