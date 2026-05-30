// backend/utils/ssoVerification.js
const jwt = require('jsonwebtoken');
const jwksClient = require('jwks-rsa');

/**
 * SSO Token Verification Utility - RS256 ONLY
 * Uses JWKS-RSA for proper RS256 token verification
 */
class SSOVerification {
  constructor(config) {
    this.config = config;
    this.jwksClient = null;
    
    // Initialize JWKS client if URL is provided
    if (process.env.SSO_JWKS_URL) {
      this.jwksClient = jwksClient({
        jwksUri: process.env.SSO_JWKS_URL,
        cache: true,
        cacheMaxAge: 600000, // 10 minutes
        cacheMaxEntries: 5,
        jwksRequestsPerMinute: 10,
        requestHeaders: {},
        timeout: 30000
      });
      
      console.log('[SSOVerification] JWKS client initialized with URL:', process.env.SSO_JWKS_URL);
    } else {
      console.warn('[SSOVerification] SSO_JWKS_URL not configured, SSO will be disabled');
      // Don't throw error here - let verifyToken handle it
    }
  }

  /**
   * Get signing key using JWKS client
   * @param {Object} header - JWT header
   * @param {Function} callback - Callback function
   */
  getKey(header, callback) {
    if (!this.jwksClient) {
      return callback(new Error('JWKS client not initialized'));
    }

    console.log('[SSOVerification] Getting signing key for kid:', header.kid);
    
    this.jwksClient.getSigningKey(header.kid, (err, key) => {
      if (err) {
        console.error('[SSOVerification] Error getting signing key:', err.message);
        return callback(err);
      }
      
      const signingKey = key.getPublicKey();
      console.log('[SSOVerification] Successfully retrieved signing key');
      callback(null, signingKey);
    });
  }

  /**
   * Verify SSO token using JWKS-based verification (RS256 ONLY)
   * @param {string} token - JWT token to verify
   * @returns {Promise<Object>} Decoded token payload
   */
  async verifyToken(token) {
    if (!token) {
      throw new Error('No token provided');
    }

    console.log('[SSOVerification] Starting RS256 token verification...');
    console.log('[SSOVerification] Token preview:', token.substring(0, 50) + '...');

    // Decode token header to check algorithm
    let decodedHeader;
    try {
      decodedHeader = jwt.decode(token, { complete: true });
      if (!decodedHeader || !decodedHeader.header) {
        throw new Error('Invalid token structure');
      }
      console.log('[SSOVerification] Token header:', {
        alg: decodedHeader.header.alg,
        typ: decodedHeader.header.typ,
        kid: decodedHeader.header.kid
      });
      
      // Enforce RS256 algorithm
      if (decodedHeader.header.alg !== 'RS256') {
        throw new Error(`Unsupported algorithm: ${decodedHeader.header.alg}. Only RS256 is supported.`);
      }
    } catch (e) {
      console.warn('[SSOVerification] Could not decode token header:', e.message);
      throw new Error('Invalid token format or unsupported algorithm');
    }

    // Check if SSO is configured
    if (!this.isConfigured()) {
      throw new Error('SSO not configured - JWKS URL required');
    }

    let decoded = null;

    // JWKS-based verification (ONLY METHOD)
    if (this.jwksClient && decodedHeader.header.kid) {
      try {
        console.log('[SSOVerification] Attempting JWKS-based verification');
        
        decoded = await new Promise((resolve, reject) => {
          jwt.verify(token, (header, callback) => {
            this.getKey(header, callback);
          }, {
            algorithms: ['RS256'], // RS256 ONLY
            issuer: this.config.issuer || 'sso-portal',
            audience: this.config.audience || 'sso-apps'
          }, (err, decoded) => {
            if (err) {
              reject(err);
            } else {
              resolve(decoded);
            }
          });
        });
        
        console.log('[SSOVerification] Successfully verified with JWKS');
        console.log('[SSOVerification] Token verified for user:', decoded.sub || decoded.user?.email);
        
      } catch (e) {
        console.error('[SSOVerification] JWKS verification failed:', e.message);
        console.error('[SSOVerification] JWKS URL:', process.env.SSO_JWKS_URL);
        throw new Error(`Token verification failed: ${e.message}`);
      }
    } else {
      throw new Error('JWKS client not available or token missing kid');
    }

    if (!decoded) {
      console.error('[SSOVerification] Token verification failed');
      throw new Error('Token verification failed');
    }

    // Log full token structure for debugging (before validation)
    console.log('[SSOVerification] Decoded token keys:', Object.keys(decoded));
    if (decoded.user) {
      console.log('[SSOVerification] User object keys:', Object.keys(decoded.user));
      console.log('[SSOVerification] User object:', {
        id: decoded.user.id,
        email: decoded.user.email,
        name: decoded.user.name,
        role: decoded.user.role
      });
    }
    
    // Validate required claims
    try {
      this.validateClaims(decoded);
    } catch (validationError) {
      console.error('[SSOVerification] Validation error:', validationError.message);
      console.error('[SSOVerification] Full token structure (safe):', JSON.stringify({
        sub: decoded.sub,
        iss: decoded.iss,
        aud: decoded.aud,
        user: decoded.user,
        email: decoded.email,
        employeeId: decoded.employeeId,
        allKeys: Object.keys(decoded)
      }, null, 2));
      throw validationError;
    }
    
    console.log('[SSOVerification] Token verification successful for user:', decoded.sub || decoded.user?.email);
    return decoded;
  }

  /**
   * Validate required claims in the token
   * @param {Object} decoded - Decoded token payload
   */
  validateClaims(decoded) {
    console.log('[SSOVerification] Validating token claims...');
    console.log('[SSOVerification] Token structure:', {
      hasSub: !!decoded.sub,
      hasUser: !!decoded.user,
      hasUserEmail: !!(decoded.user && decoded.user.email),
      hasEmail: !!decoded.email,
      userKeys: decoded.user ? Object.keys(decoded.user) : [],
      topLevelKeys: Object.keys(decoded)
    });
    
    // Check if user info is in the token - more flexible validation
    // Accept if we have: user.email, email, or at least sub (user ID)
    const hasUserInfo = 
      (decoded.user && decoded.user.email) || 
      decoded.email ||
      (decoded.user && decoded.user.id) ||
      decoded.sub; // sub (subject) is the user ID, which is sufficient
    
    if (!hasUserInfo) {
      console.error('[SSOVerification] Token structure:', JSON.stringify(decoded, null, 2));
      throw new Error('Missing required user information in token. Expected user.email, email, or sub field.');
    }
    
    // If we only have sub but no email, we'll need to fetch user info from SSO
    // For now, log a warning but allow it
    if (!decoded.user?.email && !decoded.email && decoded.sub) {
      console.warn('[SSOVerification] Token has sub but no email. Email will need to be fetched from SSO or user lookup.');
    }
    
    console.log('[SSOVerification] Token claims validated successfully');
  }

  /**
   * Extract user claims from decoded token
   * @param {Object} decoded - Decoded token payload
   * @returns {Object} User claims
   */
  async extractUserClaims(decoded) {
    console.log('[SSOVerification] Extracting user claims from token...');
    
    const user = decoded.user || {};
    // Prioritize appEmail (app-specific email) over SSO email for user lookup
    let email = decoded.appEmail || user.email || decoded.email;
    const emailSource = decoded.appEmail ? 'appEmail' : (user.email ? 'user.email' : 'email');
    const name = user.name || decoded.name;
    const sub = decoded.sub || user.id;
    
    if (email) {
      console.log(`[SSOVerification] Using email from ${emailSource}: ${email}`);
    }
    
    // If no email found yet, check all possible locations in the token
    if (!email) {
      console.warn('[SSOVerification] Email not found in standard locations, checking all token fields...');
      console.log('[SSOVerification] Full decoded token structure:', JSON.stringify(decoded, null, 2));
      
      // Try alternative locations
      if (decoded.user && typeof decoded.user === 'object') {
        // Check all properties of user object
        for (const key of Object.keys(decoded.user)) {
          if (key.toLowerCase().includes('email') || key.toLowerCase() === 'mail') {
            email = decoded.user[key];
            console.log(`[SSOVerification] Found email in user.${key}:`, email);
            break;
          }
        }
      }
      
      // Check top-level fields
      if (!email) {
        for (const key of Object.keys(decoded)) {
          if ((key.toLowerCase().includes('email') || key.toLowerCase() === 'mail') && typeof decoded[key] === 'string') {
            email = decoded[key];
            console.log(`[SSOVerification] Found email in ${key}:`, email);
            break;
          }
        }
      }
    }
    
    if (!email) {
      console.error('[SSOVerification] No email found in token and no sub available');
      console.error('[SSOVerification] Token structure:', {
        hasSub: !!decoded.sub,
        hasUser: !!decoded.user,
        hasEmail: !!decoded.email,
        userKeys: decoded.user ? Object.keys(decoded.user) : []
      });
      throw new Error('Email is required but not found in token. Token must contain user.email, email, or sub.');
    }
    
    const claims = {
      id: sub,
      email,
      name: name || email.split('@')[0],
      role: null,
      tokenRole: user.role || decoded.role || null,
      department: user.department || decoded.department || null,
      position: user.position || decoded.position || null,
      employeeId: user.employeeId || decoded.employeeId || decoded.employee_id || null,
      authMethod: 'SSO'
    };
    
    console.log('[SSOVerification] Extracted claims:', {
      email: claims.email,
      name: claims.name,
      tokenRole: claims.tokenRole,
      employeeId: claims.employeeId
    });
    
    return claims;
  }

  /**
   * Check if SSO is properly configured
   * @returns {boolean} True if configured
   */
  isConfigured() {
    const hasJwksUrl = !!process.env.SSO_JWKS_URL;
    const hasJwksClient = !!this.jwksClient;
    
    console.log('[SSOVerification] Configuration check:', {
      hasJwksUrl,
      hasJwksClient,
      jwksUrl: process.env.SSO_JWKS_URL
    });
    
    return hasJwksUrl && hasJwksClient;
  }
}

module.exports = SSOVerification;

