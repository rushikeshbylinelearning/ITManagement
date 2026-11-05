// Central export for all middleware

const { auth, optionalAuth, generateToken, setAuthCookie, clearAuthCookie } = require('./auth');
const { adminOnly, adminOrManager, hasRole, ownerOrAdmin, isStaff, idsMatch, ownerId, ownsResource } = require('./admin');
const { upload, uploadImage, uploadDocument, uploadMultiple, handleMulterError } = require('./upload');
const { verifyApiKey, optionalApiKey } = require('./scanner');
const {
  apiLimiter,
  authLimiter,
  scannerLimiter,
  uploadLimiter,
  passwordResetLimiter,
} = require('./rateLimiter');
const { requireRole, requireRoleLevel, getRoleLevel, hasRoleLevel } = require('./rbac');

module.exports = {
  // Auth middleware
  auth,
  optionalAuth,
  generateToken,
  setAuthCookie,
  clearAuthCookie,
  
  // Admin middleware
  adminOnly,
  adminOrManager,
  hasRole,
  ownerOrAdmin,
  isStaff,
  idsMatch,
  ownerId,
  ownsResource,
  
  // RBAC middleware
  requireRole,
  requireRoleLevel,
  getRoleLevel,
  hasRoleLevel,
  
  // Upload middleware
  upload,
  uploadImage,
  uploadDocument,
  uploadMultiple,
  handleMulterError,
  
  // Scanner middleware
  verifyApiKey,
  optionalApiKey,
  
  // Rate limiters
  apiLimiter,
  authLimiter,
  scannerLimiter,
  uploadLimiter,
  passwordResetLimiter,
};
