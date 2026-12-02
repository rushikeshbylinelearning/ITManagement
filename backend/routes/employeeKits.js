const express = require('express');
const router = express.Router();
const { auth, isStaff, idsMatch } = require('../middleware');
const { asyncHandler, validatePagination, AppError } = require('../utils');
const employeeKitService = require('../services/employeeKitService');

const isStaffOrSuper = (user) => isStaff(user) || user?.role === 'super_admin';

/**
 * Employee-level view of everything allocated to one person.
 * Base path: /api/employee-kits
 *
 * Staff can list and view any employee. Regular users can view only themselves.
 */
router.get(
  '/',
  auth,
  asyncHandler(async (req, res) => {
    if (!isStaffOrSuper(req.user)) {
      throw new AppError('Access denied. Staff only.', 403);
    }
    const { page, limit, search } = req.query;
    const { page: validPage, limit: validLimit } = validatePagination(page || 1, limit || 20);
    const { employees, total } = await employeeKitService.listEmployeeKits({
      search,
      page: validPage,
      limit: validLimit,
    });
    res.json({
      success: true,
      employees,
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
  '/:userId',
  auth,
  asyncHandler(async (req, res) => {
    const staff = isStaffOrSuper(req.user);
    if (!staff && !idsMatch(req.user._id, req.params.userId)) {
      throw new AppError('Access denied. You can only view your own kit.', 403);
    }
    const kit = await employeeKitService.getEmployeeKit(req.params.userId, {
      includeStaffFields: staff,
    });
    res.json({ success: true, ...kit });
  })
);

module.exports = router;
