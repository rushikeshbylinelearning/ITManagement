const jwt = require('jsonwebtoken');
const jwksClient = require('jwks-rsa');
const User = require('../models/User');
const SSOAuditEvent = require('../models/SSOAuditEvent');

/**
 * SSO Token Verification Utility
 * Verifies RS256 JWT tokens from the Byline SSO portal using JWKS
 */

class SSOVerification {
  constructor() {
    this.jwksUrl = process.env.SSO_JWKS_URL;
    this.issuer = process.env.SSO_ISSUER || 'sso-portal';
    this.audience = process.env.SSO_AUDIENCE || 'sso-apps';
    this.autoProvision = process.env.SSO_AUTO_PROVISION === 'true';
    this.ssoSecret = process.env.SSO_SECRET;
    
    // Initialize JWKS client for RS256 verification
    if (this.jwksUrl) {
      this.client = jwksClient({
        jwksUri: this.jwksUrl,
        cache: true,
        cacheMaxAge: 600000, // 10 minutes
        rateLimit: true,
        jwksRequestsPerMinute: 10,
      });
    }
  }

  /**
   * Get signing key from JWKS
   */
  async getKey(header) {
    return new Promise((resolve, reject) => {
      if (!this.client) {
        return reject(new Error('JWKS client not initialized'));
      }
      
      this.client.getSigningKey(header.kid, (err, key) => {
        if (err) {
          return reject(err);
        }
        const signingKey = key.getPublicKey();
        resolve(signingKey);
      });
    });
  }

  /**
   * Verify SSO token (RS256 with JWKS)
   */
  async verifyToken(token) {
    try {
      // Decode token without verification first to get header
      const decoded = jwt.decode(token, { complete: true });
      
      if (!decoded) {
        throw new Error('Invalid token format');
      }
      
      // Get signing key from JWKS
      const key = await this.getKey(decoded.header);
      
      // Verify token with public key
      const verified = jwt.verify(token, key, {
        issuer: this.issuer,
        audience: this.audience,
        algorithms: ['RS256'],
      });
      
      return {
        success: true,
        payload: verified,
      };
    } catch (error) {
      console.error('SSO token verification failed:', error);
      return {
        success: false,
        error: error.message,
        errorCode: error.name,
      };
    }
  }

  /**
   * Verify SSO token with shared secret (fallback/simplified)
   */
  async verifyTokenWithSecret(token) {
    try {
      if (!this.ssoSecret) {
        throw new Error('SSO_SECRET not configured');
      }
      
      const verified = jwt.verify(token, this.ssoSecret, {
        issuer: this.issuer,
        audience: this.audience,
      });
      
      return {
        success: true,
        payload: verified,
      };
    } catch (error) {
      console.error('SSO token verification with secret failed:', error);
      return {
        success: false,
        error: error.message,
        errorCode: error.name,
      };
    }
  }

  /**
   * Process SSO login
   */
  async processSSOLogin(token, ipAddress, userAgent, origin) {
    try {
      // Verify token (try JWKS first, then secret fallback)
      let verification = await this.verifyToken(token);
      
      if (!verification.success && this.ssoSecret) {
        console.log('JWKS verification failed, trying shared secret...');
        verification = await this.verifyTokenWithSecret(token);
      }
      
      if (!verification.success) {
        await this.logAuditEvent({
          eventType: 'sso-login-failure',
          success: false,
          errorMessage: verification.error,
          errorCode: verification.errorCode,
          ipAddress,
          userAgent,
          origin,
        });
        
        return {
          success: false,
          error: 'Invalid SSO token',
        };
      }
      
      const payload = verification.payload;
      
      // Extract user info from token
      const ssoId = payload.sub || payload.ssoId;
      const email = payload.email;
      const name = payload.name || email.split('@')[0];
      
      if (!ssoId || !email) {
        await this.logAuditEvent({
          eventType: 'sso-login-failure',
          success: false,
          errorMessage: 'Missing required fields in SSO token',
          tokenPayload: new Map(Object.entries(payload)),
          ipAddress,
          userAgent,
          origin,
        });
        
        return {
          success: false,
          error: 'Invalid SSO token payload',
        };
      }
      
      // Find or create user
      let user = await User.findOne({ ssoId });
      
      if (!user) {
        // Try to find by email
        user = await User.findOne({ email });
        
        if (user) {
          // Link existing account to SSO
          user.ssoId = ssoId;
          user.ssoProvider = 'byline-sso';
          user.isVerified = true;
        } else if (this.autoProvision) {
          // Auto-provision new user
          user = new User({
            name,
            email,
            ssoId,
            ssoProvider: 'byline-sso',
            role: payload.role || 'user',
            department: payload.department,
            isVerified: true,
            isActive: true,
          });
          
          await this.logAuditEvent({
            eventType: 'sso-auto-provision',
            success: true,
            ssoId,
            email,
            userName: name,
            wasAutoProvisioned: true,
            provisionedData: new Map([
              ['name', name],
              ['email', email],
              ['role', user.role],
              ['department', user.department || ''],
            ]),
            ipAddress,
            userAgent,
            origin,
          });
        } else {
          // Auto-provisioning disabled
          await this.logAuditEvent({
            eventType: 'sso-login-failure',
            success: false,
            errorMessage: 'User not found and auto-provisioning is disabled',
            ssoId,
            email,
            ipAddress,
            userAgent,
            origin,
          });
          
          return {
            success: false,
            error: 'User not found. Please contact administrator.',
          };
        }
      }
      
      // Update last SSO login
      user.lastSSOLogin = new Date();
      user.lastLogin = new Date();
      user.loginCount = (user.loginCount || 0) + 1;
      await user.save();
      
      // Log successful SSO login
      await this.logAuditEvent({
        eventType: 'sso-login-success',
        success: true,
        user: user._id,
        ssoId,
        email,
        userName: user.name,
        tokenPayload: new Map(Object.entries(payload)),
        issuer: payload.iss,
        audience: payload.aud,
        ipAddress,
        userAgent,
        origin,
      });
      
      return {
        success: true,
        user,
        isNewUser: !user.lastSSOLogin,
      };
    } catch (error) {
      console.error('SSO login processing error:', error);
      
      await this.logAuditEvent({
        eventType: 'sso-login-failure',
        success: false,
        errorMessage: error.message,
        ipAddress,
        userAgent,
        origin,
      });
      
      return {
        success: false,
        error: 'SSO login failed',
      };
    }
  }

  /**
   * Log SSO audit event
   */
  async logAuditEvent(eventData) {
    try {
      await SSOAuditEvent.logEvent(eventData);
    } catch (error) {
      console.error('Failed to log SSO audit event:', error);
    }
  }

  /**
   * Validate SSO configuration
   */
  isConfigured() {
    return !!(this.jwksUrl || this.ssoSecret);
  }
}

module.exports = new SSOVerification();
