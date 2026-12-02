const express = require('express');
const fs = require('fs');
const router = express.Router();
const { auth, adminOrManager, isStaff, uploadDocument, handleMulterError } = require('../middleware');
const { asyncHandler, validatePagination, AppError } = require('../utils');
const softwareAccountService = require('../services/softwareAccountService');

/**
 * Software / service login records.
 * Base path: /api/software-accounts
 *
 * Passwords are never stored or returned by these endpoints.
 */

const assertStaff = (req) => {
  if (!isStaff(req.user) && req.user?.role !== 'super_admin') {
    throw new AppError('Access denied. Staff only.', 403);
  }
};

const canManageAccounts = (req, res, next) => {
  if (req.user?.role === 'super_admin') return next();
  return adminOrManager(req, res, next);
};

router.get(
  '/',
  auth,
  asyncHandler(async (req, res) => {
    assertStaff(req);
    const { page, limit, search } = req.query;
    const { page: validPage, limit: validLimit } = validatePagination(page || 1, limit || 25);
    const { accounts, total } = await softwareAccountService.listAccounts({
      search,
      page: validPage,
      limit: validLimit,
    });
    res.json({
      success: true,
      accounts,
      pagination: {
        total,
        page: validPage,
        limit: validLimit,
        pages: Math.ceil(total / validLimit),
      },
    });
  })
);

router.post(
  '/',
  auth,
  canManageAccounts,
  asyncHandler(async (req, res) => {
    const account = await softwareAccountService.createAccount(req.body, req.user._id);
    res.status(201).json({ success: true, msg: 'Login record created', account });
  })
);

router.post(
  '/import',
  auth,
  canManageAccounts,
  uploadDocument.single('file'),
  handleMulterError,
  asyncHandler(async (req, res) => {
    if (!req.file) {
      throw new AppError('Select an Excel file to import', 400);
    }
    try {
      const result = await softwareAccountService.importFromFile({
        filePath: req.file.path,
        sourceName: req.file.originalname,
        actorId: req.user._id,
      });
      res.json({
        success: true,
        msg: `Imported ${result.total} login rows (${result.created} new, ${result.updated} updated)`,
        result,
      });
    } finally {
      fs.promises.unlink(req.file.path).catch(() => {});
    }
  })
);

router.post(
  '/bulk-delete',
  auth,
  canManageAccounts,
  asyncHandler(async (req, res) => {
    const { deletedCount } = await softwareAccountService.bulkDeleteAccounts(req.body?.ids);
    res.json({
      success: true,
      msg: `Deleted ${deletedCount} login record${deletedCount === 1 ? '' : 's'}`,
      deletedCount,
    });
  })
);

router.put(
  '/:id',
  auth,
  canManageAccounts,
  asyncHandler(async (req, res) => {
    const account = await softwareAccountService.updateAccount(req.params.id, req.body, req.user._id);
    res.json({ success: true, msg: 'Login record updated', account });
  })
);

router.delete(
  '/:id',
  auth,
  canManageAccounts,
  asyncHandler(async (req, res) => {
    await softwareAccountService.deleteAccount(req.params.id);
    res.json({ success: true, msg: 'Login record deleted' });
  })
);

module.exports = router;
