/**
 * Scanner API middleware
 * Optional API key verification for scanner endpoints
 */

const verifyApiKey = (req, res, next) => {
  const apiKey = process.env.SCANNER_API_KEY;
  
  // If no API key is configured, allow access
  if (!apiKey) {
    return next();
  }
  
  // Get API key from header
  const providedKey = req.header('X-Scanner-Key');
  
  if (!providedKey || providedKey !== apiKey) {
    return res.status(403).json({
      success: false,
      msg: 'Invalid or missing API key',
    });
  }
  
  next();
};

/**
 * Optional API key middleware (doesn't reject if key is missing)
 */
const optionalApiKey = (req, res, next) => {
  const apiKey = process.env.SCANNER_API_KEY;
  
  if (!apiKey) {
    return next();
  }
  
  const providedKey = req.header('X-Scanner-Key');
  
  // If key is configured and provided, verify it
  if (providedKey && providedKey !== apiKey) {
    return res.status(403).json({
      success: false,
      msg: 'Invalid API key',
    });
  }
  
  next();
};

module.exports = {
  verifyApiKey,
  optionalApiKey,
};
