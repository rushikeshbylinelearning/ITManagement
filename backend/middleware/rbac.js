/**
 * Role-Based Access Control (RBAC) middleware
 * Implements role hierarchy and authorization helpers
 */

// Role hierarchy levels (higher number = more privileges)
const ROLE_HIERARCHY = {
  super_admin: 5,
  admin: 4,
  manager: 3,
  technician: 2,
  user: 1,
  viewer: 0,
};

/**
 * Get the numeric level for a role
 * @param {string} role - Role name
 * @returns {number} Role level (0-5)
 */
const getRoleLevel = (role) => {
  return ROLE_HIERARCHY[role] ?? -1;
};

/**
 * Check if user has at least the specified role level
 * @param {object} user - User object with role property
 * @param {number} minLevel - Minimum required level
 * @returns {boolean} True if user meets or exceeds the level
 */
const hasRoleLevel = (user, minLevel) => {
  if (!user || !user.role) return false;
  return getRoleLevel(user.role) >= minLevel;
};

/**
 * Middleware factory: require user to have one of the specified roles
 * @param {...string} roles - One or more role names
 * @returns {function} Express middleware
 */
const requireRole = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        msg: 'Authentication required',
      });
    }
    
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        msg: `Access denied. Required roles: ${roles.join(', ')}`,
      });
    }
    
    next();
  };
};

/**
 * Middleware factory: require user to have at least the specified role level
 * @param {number} minLevel - Minimum required role level
 * @returns {function} Express middleware
 */
const requireRoleLevel = (minLevel) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        msg: 'Authentication required',
      });
    }
    
    if (!hasRoleLevel(req.user, minLevel)) {
      return res.status(403).json({
        success: false,
        msg: 'Access denied. Insufficient privileges.',
      });
    }
    
    next();
  };
};

module.exports = {
  ROLE_HIERARCHY,
  getRoleLevel,
  hasRoleLevel,
  requireRole,
  requireRoleLevel,
};
