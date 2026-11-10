const express = require('express');
const router = express.Router();
const { scannerLimiter, optionalApiKey } = require('../middleware');
const scannerPayloadService = require('../services/scannerPayloadService');

/**
 * Scanner routes (public, with optional API key)
 * Base path: /api/scanner
 */

/**
 * @route   GET /api/scanner/health
 * @desc    Scanner health check
 * @access  Public
 */
router.get('/health', (req, res) => {
  res.json({
    success: true,
    status: 'healthy',
    timestamp: new Date().toISOString(),
    service: 'Byline IT Scanner',
  });
});

/**
 * @route   GET /api/scanner/resolve
 * @desc    Resolve QR code or manual query to asset/system
 * @access  Public (with optional API key and rate limiting)
 */
const handleResolve = async (req, res) => {
  try {
    const q = req.query.q || req.body?.code || req.body?.q;
    
    if (!q) {
      return res.status(400).json({
        success: false,
        msg: 'Query parameter "q" is required',
      });
    }
    
    const result = await scannerPayloadService.resolve(q);
    
    if (!result.success) {
      return res.status(404).json(result);
    }
    
    // Format for scanner display
    const formatted = scannerPayloadService.formatForScanner(result);
    
    res.json(formatted);
  } catch (error) {
    console.error('Scanner resolve error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to resolve query',
    });
  }
};

router.get('/resolve', scannerLimiter, optionalApiKey, handleResolve);
router.post('/lookup', scannerLimiter, optionalApiKey, handleResolve);
router.post('/resolve', scannerLimiter, optionalApiKey, handleResolve);

/**
 * @route   GET /api/scanner/systems/:id
 * @desc    Get system details by system ID
 * @access  Public (with optional API key and rate limiting)
 */
router.get('/workstations/:id', scannerLimiter, optionalApiKey, async (req, res) => {
  try {
    const result = await scannerPayloadService.getSystemById(req.params.id);
    if (!result.success) {
      const fallback = await scannerPayloadService.resolve(req.params.id);
      if (!fallback.success) return res.status(404).json(fallback);
      return res.json(scannerPayloadService.formatForScanner(fallback));
    }
    result.type = 'workstation';
    res.json(scannerPayloadService.formatForScanner(result));
  } catch (error) {
    console.error('Scanner get workstation error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get workstation details',
    });
  }
});

router.get('/systems/:id', scannerLimiter, optionalApiKey, async (req, res) => {
  try {
    const { id } = req.params;
    
    const result = await scannerPayloadService.getSystemById(id);
    
    if (!result.success) {
      return res.status(404).json(result);
    }
    
    res.json(result);
  } catch (error) {
    console.error('Scanner get system error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get system details',
    });
  }
});

module.exports = router;
