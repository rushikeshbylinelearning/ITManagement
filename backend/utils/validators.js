/**
 * Validation utilities
 */

/**
 * Validate email format
 */
const isValidEmail = (email) => {
  const regex = /^\S+@\S+\.\S+$/;
  return regex.test(email);
};

/**
 * Validate password strength
 */
const isValidPassword = (password) => {
  // At least 6 characters
  return password && password.length >= 6;
};

/**
 * Validate MongoDB ObjectId
 */
const isValidObjectId = (id) => {
  return /^[0-9a-fA-F]{24}$/.test(id);
};

/**
 * Validate phone number (basic)
 */
const isValidPhone = (phone) => {
  // Basic validation: 10-15 digits with optional + prefix
  const regex = /^\+?[\d\s\-()]{10,15}$/;
  return regex.test(phone);
};

/**
 * Sanitize string input
 */
const sanitizeString = (str) => {
  if (typeof str !== 'string') return str;
  
  // Remove potential XSS characters
  return str
    .trim()
    .replace(/[<>]/g, '')
    .substring(0, 1000); // Limit length
};

/**
 * Validate date range
 */
const isValidDateRange = (startDate, endDate) => {
  const start = new Date(startDate);
  const end = new Date(endDate);
  
  return !isNaN(start.getTime()) && !isNaN(end.getTime()) && start <= end;
};

/**
 * Validate required fields
 */
const validateRequired = (fields, data) => {
  const missing = [];
  
  for (const field of fields) {
    if (!data[field] || (typeof data[field] === 'string' && !data[field].trim())) {
      missing.push(field);
    }
  }
  
  if (missing.length > 0) {
    return {
      valid: false,
      message: `Missing required fields: ${missing.join(', ')}`,
    };
  }
  
  return { valid: true };
};

/**
 * Validate pagination parameters
 */
const validatePagination = (page, limit) => {
  const parsedPage = parseInt(page, 10) || 1;
  const parsedLimit = parseInt(limit, 10) || 10;
  
  return {
    page: Math.max(1, parsedPage),
    limit: Math.min(100, Math.max(1, parsedLimit)), // Max 100 items per page
  };
};

/**
 * Validate enum value
 */
const isValidEnum = (value, allowedValues) => {
  return allowedValues.includes(value);
};

/**
 * Validate file upload
 */
const validateFileUpload = (file, options = {}) => {
  const {
    maxSize = 10 * 1024 * 1024, // 10MB default
    allowedTypes = ['image/jpeg', 'image/png', 'image/jpg', 'application/pdf'],
  } = options;
  
  if (!file) {
    return { valid: false, message: 'No file provided' };
  }
  
  if (file.size > maxSize) {
    return {
      valid: false,
      message: `File too large. Max size: ${maxSize / 1024 / 1024}MB`,
    };
  }
  
  if (!allowedTypes.includes(file.mimetype)) {
    return {
      valid: false,
      message: `Invalid file type. Allowed: ${allowedTypes.join(', ')}`,
    };
  }
  
  return { valid: true };
};

/**
 * Validate IP address
 */
const isValidIP = (ip) => {
  const ipv4Regex = /^(\d{1,3}\.){3}\d{1,3}$/;
  const ipv6Regex = /^([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}$/;
  
  return ipv4Regex.test(ip) || ipv6Regex.test(ip);
};

/**
 * Validate URL
 */
const isValidURL = (url) => {
  try {
    new URL(url);
    return true;
  } catch {
    return false;
  }
};

module.exports = {
  isValidEmail,
  isValidPassword,
  isValidObjectId,
  isValidPhone,
  sanitizeString,
  isValidDateRange,
  validateRequired,
  validatePagination,
  isValidEnum,
  validateFileUpload,
  isValidIP,
  isValidURL,
};
