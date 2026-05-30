// backend/routes/autoLogin.js
const express = require('express');
const router = express.Router();
const User = require('../models/User');
const jwt = require('jsonwebtoken');
const jwksClient = require('jwks-rsa');
const bcrypt = require('bcryptjs');

// JWKS client for verifying SSO tokens (from SSO portal)
const jwksUri = process.env.SSO_JWKS_URL || 'http://sso.bylinelms.com/.well-known/jwks.json';
const client = jwksClient({
  jwksUri,
  cache: true,
  rateLimit: true,
  cacheMaxAge: 900000, // 15 minutes
  cacheMaxEntries: 5,
  jwksRequestsPerMinute: 10,
  jwksRequestsTimeout: 10000
});

console.log('[IT-Management AutoLogin] JWKS client initialized');
console.log('[IT-Management AutoLogin] JWKS URL:', jwksUri);

function getKey(header, callback) {
  if (!header || !header.kid) {
    console.error('[IT-Management AutoLogin] Missing kid in token header');
    return callback(new Error('Missing key ID (kid) in token header'));
  }
  
  const kid = header.kid;
  console.log('[IT-Management AutoLogin] Fetching signing key for kid:', kid);
  
  client.getSigningKey(kid, (err, key) => {
    if (err) {
      console.error('[IT-Management AutoLogin] Error getting signing key for kid:', kid);
      return callback(err);
    }
    
    const pubKey = key.publicKey || key.rsaPublicKey;
    if (!pubKey) {
      console.error('[IT-Management AutoLogin] Public key not found in JWK');
      return callback(new Error('Public key not found in JWK'));
    }
    
    console.log('[IT-Management AutoLogin] ✅ Signing key retrieved successfully for kid:', kid);
    callback(null, pubKey);
  });
}

/**
 * Verify SSO token using JWKS (RS256 only)
 */
async function verifySSOTokenWithJWKS(token) {
  return new Promise((resolve, reject) => {
    // Decode token header first to get kid and validate format
    let decodedHeader;
    try {
      decodedHeader = jwt.decode(token, { complete: true });
      if (!decodedHeader || !decodedHeader.header) {
        return reject(new Error('Invalid token format: missing header'));
      }
      
      const kid = decodedHeader.header.kid;
      const alg = decodedHeader.header.alg;
      
      console.log('[IT-Management AutoLogin] Verifying SSO token');
      console.log('[IT-Management AutoLogin] Token header - kid:', kid || 'MISSING', 'alg:', alg || 'MISSING');
      
      if (!kid) {
        return reject(new Error('Missing kid (key ID) in token header'));
      }
      
      if (alg !== 'RS256') {
        return reject(new Error(`Invalid algorithm: ${alg}. Only RS256 is supported for SSO tokens.`));
      }
    } catch (headerError) {
      console.error('[IT-Management AutoLogin] Could not decode token header:', headerError.message);
      return reject(new Error('Invalid token format: ' + headerError.message));
    }
    
    // Verify token signature
    jwt.verify(token, getKey, { 
      algorithms: ['RS256'],
      issuer: process.env.SSO_ISSUER || 'sso-portal',
      audience: 'sso-apps',
      ignoreExpiration: false
    }, (err, decoded) => {
      if (err) {
        console.error('[IT-Management AutoLogin] ❌ SSO token verification failed');
        console.error('[IT-Management AutoLogin] Error:', err.message);
        return reject(err);
      }
      
      console.log('[IT-Management AutoLogin] ✅ Token verified successfully (RS256)');
      console.log('[IT-Management AutoLogin] Token claims:', {
        iss: decoded.iss,
        aud: decoded.aud,
        sub: decoded.sub,
        appEmail: decoded.appEmail,
        appName: decoded.appName,
        exp: new Date(decoded.exp * 1000).toISOString()
      });
      
      resolve(decoded);
    });
  });
}

/**
 * Middleware to verify SSO token from Authorization header or request body
 */
const verifySSOToken = async (req, res, next) => {
  try {
    let token = null;
    
    // Try to get token from Authorization header first
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.substring(7);
    }
    
    // If no token in header, try request body
    if (!token && req.body && req.body.token) {
      token = req.body.token;
    }
    
    // If still no token, try query parameter
    if (!token && req.query && req.query.token) {
      token = req.query.token;
    }
    
    if (!token) {
      console.log('[IT-Management AutoLogin] No SSO token found in request');
      return res.status(401).json({ 
        success: false, 
        message: 'SSO token required',
        code: 'MISSING_TOKEN',
        requiresAuth: true
      });
    }

    console.log('[IT-Management AutoLogin] Processing SSO token...');
    console.log('[IT-Management AutoLogin] Token received:', token ? token.substring(0, 50) + '...' : 'null');

    // Verify the SSO token using JWKS (RS256 only)
    const decoded = await verifySSOTokenWithJWKS(token);
    
    console.log('[IT-Management AutoLogin] Token verification successful');
    
    // Extract app-specific credentials (primary for auto-login)
    const appEmail = decoded.appEmail || decoded.email || decoded.user?.email;
    const appPassword = decoded.appPassword;
    
    if (!appEmail) {
      console.error('[IT-Management AutoLogin] Missing appEmail in token');
      return res.status(400).json({
        success: false,
        error: 'missing_app_email',
        message: 'Missing appEmail in SSO token'
      });
    }
    
    console.log('[IT-Management AutoLogin] User claims extracted:', { 
      email: appEmail, 
      hasPassword: !!appPassword
    });

    // Find existing user by appEmail (not SSO email)
    let user = await User.findOne({ email: appEmail });
    
    if (!user) {
      console.log(`[IT-Management AutoLogin] User ${appEmail} not found`);
      return res.status(403).json({ 
        success: false,
        message: 'User not found in IT Management system',
        code: 'USER_NOT_FOUND'
      });
    }
    
    console.log(`[IT-Management AutoLogin] Found existing IT Management user: ${appEmail}`);
    
    // Verify app password if provided in token
    if (appPassword && user.password) {
      try {
        const isPasswordValid = await bcrypt.compare(appPassword, user.password);
        if (!isPasswordValid) {
          console.error(`[IT-Management AutoLogin] ❌ Password verification failed for user: ${appEmail}`);
          return res.status(401).json({
            success: false,
            message: 'Invalid app credentials',
            code: 'INVALID_CREDENTIALS'
          });
        }
        console.log(`[IT-Management AutoLogin] ✅ Password verification successful for user: ${appEmail}`);
      } catch (passwordError) {
        console.error(`[IT-Management AutoLogin] ❌ Password verification error: ${passwordError.message}`);
        return res.status(500).json({
          success: false,
          message: 'Password verification failed',
          code: 'PASSWORD_VERIFICATION_ERROR'
        });
      }
    } else if (appPassword && !user.password) {
      // User has no password set, skip password verification
      console.log(`[IT-Management AutoLogin] ⚠️ User ${appEmail} has no password set, skipping password verification`);
    } else if (!appPassword) {
      // No password in token, skip verification (backward compatibility)
      console.log(`[IT-Management AutoLogin] ⚠️ No app password in token, skipping password verification`);
    }

    // Attach user to request object
    req.user = {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      employeeId: user.employeeId,
      authMethod: 'SSO'
    };

    console.log(`[IT-Management AutoLogin] SSO verification successful for: ${appEmail}`);
    next();

  } catch (err) {
    console.error('[IT-Management AutoLogin] SSO token verification failed:', err.message);
    return res.status(401).json({ 
      success: false, 
      message: 'SSO token invalid or expired',
      code: 'INVALID_TOKEN',
      error: err.message
    });
  }
};

/**
 * POST /api/auto-login/launch/:appId
 * Auto-login endpoint for SSO portal integration
 */
router.post('/launch/:appId', verifySSOToken, async (req, res) => {
  try {
    const { user } = req;
    const appId = req.params.appId;

    console.log(`✅ Auto-login request for app ${appId} by user ${user?.email || 'unknown'}`);
    console.log('[IT-Management AutoLogin] User details:', {
      id: user.id,
      email: user.email,
      role: user.role,
      name: user.name
    });

    // Create IT Management JWT token
    const payload = { 
      user: { 
        id: user.id.toString(), 
        role: user.role 
      } 
    };
    
    const itManagementToken = jwt.sign(
      payload, 
      process.env.JWT_SECRET, 
      { expiresIn: process.env.JWT_EXPIRE || '8h' }
    );

    console.log('[IT-Management AutoLogin] ✅ IT Management JWT token generated successfully');

    // Determine redirect URL based on appId or user role
    let redirectUrl = '/dashboard';
    
    if (appId === 'admin' && (user.role === 'admin' || user.role === 'technician')) {
      redirectUrl = '/admin/dashboard';
    } else if (appId === 'employee' && ['employee', 'intern', 'user'].includes(user.role)) {
      redirectUrl = '/employee/dashboard';
    }

    // Check if this is a direct browser request (from SSO redirect) or API call
    const userAgent = req.headers['user-agent'] || '';
    const isBrowserRequest = userAgent.includes('Mozilla') || userAgent.includes('Chrome') || userAgent.includes('Safari');
    
    if (isBrowserRequest) {
      // For browser requests, redirect to IT Management frontend with JWT token in query parameter
      const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5174';
      const fullRedirectUrl = `${frontendUrl}${redirectUrl}?token=${encodeURIComponent(itManagementToken)}`;
      
      console.log(`[IT-Management AutoLogin] Redirecting browser to: ${fullRedirectUrl}`);
      return res.redirect(fullRedirectUrl);
    } else {
      // For API requests (from SSO frontend), return JSON with token
      res.json({
        success: true,
        message: 'SSO auto-login successful',
        token: itManagementToken,
        redirectUrl: redirectUrl,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          authMethod: 'SSO'
        }
      });
    }

  } catch (err) {
    console.error('❌ Auto-login error:', err);
    res.status(500).json({ 
      success: false, 
      message: 'Auto-login failed', 
      error: err.message 
    });
  }
});

/**
 * GET /api/auto-login/status
 * Check auto-login service status
 */
router.get('/status', (req, res) => {
  const ssoConfigured = !!(
    process.env.SSO_JWKS_URL || 
    process.env.SSO_PUBLIC_KEY || 
    process.env.SSO_VALIDATE_URL ||
    (process.env.SSO_SECRET && process.env.SSO_SECRET !== 'sso-secret-key-change-in-production')
  );

  res.json({
    success: true,
    autoLoginEnabled: ssoConfigured,
    ssoConfigured: ssoConfigured,
    ssoJwksUrl: process.env.SSO_JWKS_URL || null,
    ssoPublicKey: process.env.SSO_PUBLIC_KEY ? 'configured' : null,
    ssoValidateUrl: process.env.SSO_VALIDATE_URL || null,
    timestamp: new Date().toISOString()
  });
});

module.exports = router;

















