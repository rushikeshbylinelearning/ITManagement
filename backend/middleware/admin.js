/**
 * Admin role authorization middleware
 * Must be used after auth middleware
 */

const STAFF_ROLES = ['admin', 'manager', 'technician'];

/**
 * Staff roles can view all systems and tickets.
 * Regular users are limited to their own assigned systems and raised tickets.
 */
const isStaff = (user) => STAFF_ROLES.includes(user?.role);

const idsMatch = (a, b) => {
  if (!a || !b) return false;
  return a.toString() === b.toString();
};

const ownerId = (ref) => {
  if (!ref) return null;
  return ref._id || ref;
};

const ownsResource = (user, ownerRef) => idsMatch(user?._id, ownerId(ownerRef));

/**
 * Check if user is admin
 */
const adminOnly = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      msg: 'Authentication required',
    });
  }
  
  if (req.user.role !== 'admin') {
    return res.status(403).json({
      success: false,
      msg: 'Access denied. Admin privileges required.',
    });
  }
  
  next();
};

/**
 * Check if user is admin or manager
 */
const adminOrManager = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      msg: 'Authentication required',
    });
  }
  
  if (!['admin', 'manager'].includes(req.user.role)) {
    return res.status(403).json({
      success: false,
      msg: 'Access denied. Admin or Manager privileges required.',
    });
  }
  
  next();
};

/**
 * Check if user has any of the specified roles
 */
const hasRole = (...roles) => {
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
 * Check if user owns the resource or is admin
 */
const ownerOrAdmin = (resourceUserIdField = 'userId') => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        msg: 'Authentication required',
      });
    }
    
    // Admin can access anything
    if (req.user.role === 'admin') {
      return next();
    }
    
    // Check if user owns the resource
    const resourceUserId = req.params[resourceUserIdField] || req.body[resourceUserIdField];
    
    if (resourceUserId && resourceUserId.toString() === req.user._id.toString()) {
      return next();
    }
    
    return res.status(403).json({
      success: false,
      msg: 'Access denied. You can only access your own resources.',
    });
  };
};

module.exports = {
  adminOnly,
  adminOrManager,
  hasRole,
  ownerOrAdmin,
  isStaff,
  idsMatch,
  ownerId,
  ownsResource,
};
