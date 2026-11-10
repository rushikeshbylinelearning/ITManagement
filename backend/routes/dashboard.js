const express = require('express');
const router = express.Router();
const { auth, isStaff } = require('../middleware');
const { asyncHandler } = require('../utils');
const dailyStatusService = require('../services/dailyStatusService');

/**
 * Dashboard routes
 * Base path: /api/dashboard
 */

// Get dashboard statistics
router.get('/stats', auth, asyncHandler(async (req, res) => {
  const stats = await dailyStatusService.getDashboardStats(
    isStaff(req.user) ? undefined : req.user._id
  );
  
  res.json({
    success: true,
    stats,
  });
}));

// Get user-specific dashboard data
router.get('/my-stats', auth, asyncHandler(async (req, res) => {
  const userStats = await dailyStatusService.getUserDailyStats(req.user._id);
  
  res.json({
    success: true,
    stats: userStats,
  });
}));

// Get weekly trends
router.get('/trends/weekly', auth, asyncHandler(async (req, res) => {
  const trends = await dailyStatusService.getWeeklyTrends(
    isStaff(req.user) ? undefined : req.user._id
  );
  
  res.json({
    success: true,
    trends,
  });
}));

module.exports = router;
