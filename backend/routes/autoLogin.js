const express = require('express');
const router = express.Router();
const ssoVerification = require('../utils/ssoVerification');
const { generateToken, setAuthCookie } = require('../middleware');
const { getClientIP } = require('../utils');

/**
 * SSO Auto-login routes
 * Base path: /api/auto-login
 * 
 * IMPORTANT: This must be mounted BEFORE protected routes
 */

/**
 * @route   POST /api/auto-login
 * @desc    SSO auto-login callback
 * @access  Public
 */
router.post('/', async (req, res) => {
  try {
    const { token } = req.body;
    
    if (!token) {
      return res.status(400).json({
        success: false,
        msg: 'SSO token is required',
      });
    }
    
    // Get request context
    const ipAddress = getClientIP(req);
    const userAgent = req.headers['user-agent'] || '';
    const origin = req.headers['origin'] || req.headers['referer'] || '';
    
    // Process SSO login
    const result = await ssoVerification.processSSOLogin(
      token,
      ipAddress,
      userAgent,
      origin
    );
    
    if (!result.success) {
      return res.status(401).json({
        success: false,
        msg: result.error || 'SSO authentication failed',
      });
    }
    
    const { user, isNewUser } = result;
    
    // Generate JWT token for this app
    const appToken = generateToken(user._id);
    setAuthCookie(res, appToken);
    
    res.json({
      success: true,
      msg: isNewUser ? 'Account created and logged in successfully' : 'Logged in successfully',
      isNewUser,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        department: user.department,
        ssoProvider: user.ssoProvider,
      },
      token: appToken,
    });
  } catch (error) {
    console.error('Auto-login error:', error);
    res.status(500).json({
      success: false,
      msg: 'SSO authentication failed',
      error: error.message,
    });
  }
});

/**
 * @route   GET /api/auto-login/verify
 * @desc    Verify SSO token without logging in
 * @access  Public
 */
router.get('/verify', async (req, res) => {
  try {
    const token = req.query.token || req.header('X-SSO-Token');
    
    if (!token) {
      return res.status(400).json({
        success: false,
        msg: 'SSO token is required',
      });
    }
    
    // Verify token
    const verification = await ssoVerification.verifyToken(token);
    
    if (!verification.success) {
      return res.status(401).json({
        success: false,
        msg: 'Invalid SSO token',
        error: verification.error,
      });
    }
    
    res.json({
      success: true,
      valid: true,
      payload: {
        sub: verification.payload.sub,
        email: verification.payload.email,
        name: verification.payload.name,
        iss: verification.payload.iss,
        aud: verification.payload.aud,
      },
    });
  } catch (error) {
    console.error('SSO verify error:', error);
    res.status(500).json({
      success: false,
      msg: 'Token verification failed',
    });
  }
});

/**
 * @route   GET /api/auto-login/config
 * @desc    Get SSO configuration status
 * @access  Public
 */
router.get('/config', (req, res) => {
  res.json({
    success: true,
    sso: {
      enabled: ssoVerification.isConfigured(),
      issuer: process.env.SSO_ISSUER,
      autoProvision: process.env.SSO_AUTO_PROVISION === 'true',
    },
  });
});

module.exports = router;
