// routes/auth.js

const express = require('express');
const bcrypt = require('bcryptjs');
const jwt =require('jsonwebtoken');
const User = require('../models/User');
const router = express.Router();
const AUTH_COOKIE_NAME = 'itm_token';

const DEFAULT_SSO_ROLE = (() => {
    const allowed = ['admin', 'technician', 'employee', 'intern', 'user'];
    const envRole = process.env.SSO_DEFAULT_ROLE;
    if (envRole && typeof envRole === 'string') {
        const normalized = envRole.trim().toLowerCase();
        const match = allowed.find(role => role === normalized);
        if (match) {
            return match;
        }
    }
    return 'employee';
})();

// @route   POST /api/auth/register
// @desc    Register a new user
// @access  Public
router.post('/register', async (req, res) => {
    const { name, email, password, role, employeecode, seatNumber } = req.body;

    if (!name || !email || !password || !employeecode) {
        return res.status(400).json({ msg: 'Please enter all required fields' });
    }

    try {
        const normalizedEmail = email.trim().toLowerCase();
        let user = await User.findOne({ email: normalizedEmail });
        if (user) return res.status(400).json({ msg: 'User already exists' });

        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        const newUser_data = {
            name,
            email: normalizedEmail,
            password: hashedPassword,
            employeeId: employeecode // Correct field name
        };

        if (seatNumber) newUser_data.seatNumber = seatNumber;
        
        if (role && ['admin', 'technician', 'employee', 'intern', 'user'].includes(role)) {
            newUser_data.role = role;
        }

        user = new User(newUser_data);
        await user.save();

        res.status(201).json({ msg: 'User registered successfully' });
    } catch (err) {
        console.error('REGISTRATION ERROR:', err.message);
        res.status(500).send('Server error');
    }
});

// @route   POST /api/auth/login
// @desc    Authenticate user and get token in cookie
// @access  Public
router.post('/login', async (req, res) => {
    const { email, password, loginType } = req.body;

    if (!email || !password) {
        return res.status(400).json({ msg: 'Please provide email and password.' });
    }

    const allowedRoles = {
        admin: ['admin', 'technician'],
        employee: ['employee', 'intern', 'user']
    };

    // Backward compatibility: older clients may not send loginType.
    // Defaulting to employee portal keeps login functional on stale hosted bundles.
    const normalizedLoginType = typeof loginType === 'string' && loginType.trim()
        ? loginType.trim().toLowerCase()
        : 'employee';

    if (!allowedRoles[normalizedLoginType]) {
        return res.status(400).json({ msg: 'Invalid login type specified.' });
    }

    try {
        const normalizedEmail = email.trim().toLowerCase();
        console.log('[AUTH][LOGIN] Attempt', {
            email: normalizedEmail,
            loginType: normalizedLoginType,
            hasPassword: typeof password === 'string' && password.length > 0,
            ip: req.ip,
            userAgent: req.get('User-Agent')
        });
        const user = await User.findOne({ email: normalizedEmail });

        if (!user) {
            console.log('[AUTH][LOGIN] Rejected: user not found', { email: normalizedEmail });
            return res.status(400).json({ msg: 'Invalid credentials' });
        }

        if (!allowedRoles[normalizedLoginType].includes(user.role)) {
            console.log('[AUTH][LOGIN] Rejected: role mismatch', {
                email: normalizedEmail,
                userRole: user.role,
                loginType: normalizedLoginType
            });
            return res.status(403).json({ msg: 'Access denied for this login portal.' });
        }

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            console.log('[AUTH][LOGIN] Rejected: password mismatch', { email: normalizedEmail });
            return res.status(400).json({ msg: 'Invalid credentials' });
        }

        const payload = { user: { id: user.id, role: user.role } };
        
        const token = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRE || '8h' });

        // --- ✅ CRITICAL FIX FOR DEVELOPMENT ---
        const options = {
            httpOnly: true,
            expires: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days
            // This ensures cookies work on http://localhost during development
            secure: process.env.NODE_ENV === 'production'
        };

        res.status(200)
           .cookie(AUTH_COOKIE_NAME, token, options)
           .json({
               success: true,
               user: {
                   id: user.id,
                   name: user.name,
                   email: user.email,
                   role: user.role,
                   domain: user.domain,
                   employeeId: user.employeeId
               }
           });
        console.log('[AUTH][LOGIN] Success', { email: normalizedEmail, role: user.role });

    } catch (err) {
        console.error('🚨 LOGIN ERROR:', err);
        res.status(500).send('Server error');
    }
});


// @route   GET /api/auth/me
// @desc    Get current user from cookie
// @access  Public
router.get('/me', async (req, res) => {
    try {
        let token;
        
        console.log('🔍 Auth /me endpoint called:', {
            hasCookies: !!req.cookies,
            cookieKeys: req.cookies ? Object.keys(req.cookies) : [],
            userAgent: req.get('User-Agent'),
            timestamp: new Date().toISOString()
        });
        
        // Check for token in cookie
        if (req.cookies && req.cookies[AUTH_COOKIE_NAME]) {
            token = req.cookies[AUTH_COOKIE_NAME];
            console.log(`🍪 Token found in '${AUTH_COOKIE_NAME}' cookie:`, {
                tokenLength: token ? token.length : 0,
                tokenPreview: token ? token.substring(0, 20) + '...' : 'none'
            });
        } else if (req.cookies && req.cookies.token) {
            // Backward compatibility with old cookie name
            token = req.cookies.token;
            console.log('🍪 Token found in cookie:', {
                tokenLength: token ? token.length : 0,
                tokenPreview: token ? token.substring(0, 20) + '...' : 'none'
            });
        }

        // Make sure token exists
        if (!token || token === 'none') {
            console.log('❌ No valid token found');
            return res.status(401).json({ 
                success: false,
                msg: 'Not authenticated, no token provided' 
            });
        }

        // Verify token
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        console.log('✅ Token verified successfully:', {
            userId: decoded.user.id,
            userRole: decoded.user.role,
            userEmail: decoded.user.email,
            tokenExpiry: new Date(decoded.exp * 1000).toISOString()
        });
        
        // Get user from database
        const user = await User.findById(decoded.user.id).select('-password');
        
        if (!user) {
            console.log('❌ User not found in database:', decoded.user.id);
            return res.status(401).json({ 
                success: false,
                msg: 'User not found' 
            });
        }

        console.log('✅ User retrieved from database:', {
            userId: user.id,
            userEmail: user.email,
            userRole: user.role,
            userName: user.name
        });

        res.status(200).json({
            success: true,
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                role: user.role,
                domain: user.domain,
                employeeId: user.employeeId
            }
        });

    } catch (err) {
        console.error('❌ Token verification failed:', {
            error: err.message,
            stack: err.stack,
            timestamp: new Date().toISOString()
        });
        return res.status(401).json({ 
            success: false,
            msg: 'Invalid or expired token' 
        });
    }
});

// @route   GET /api/auth/logout
// @desc    Log user out by clearing the cookie
// @access  Public
router.get('/logout', (req, res) => {
    const clearOptions = {
        expires: new Date(Date.now() + 10 * 1000),
        httpOnly: true
    };
    res.cookie(AUTH_COOKIE_NAME, 'none', clearOptions);
    // Backward compatibility clear
    res.cookie('token', 'none', clearOptions);
    res.status(200).json({ success: true, msg: 'User logged out successfully' });
});

// @route   POST /api/auth/sso-login
// @desc    Authenticate user using SSO token from query parameter
// @access  Public
router.post('/sso-login', async (req, res) => {
    try {
        let token = req.body?.token || req.body?.sso_token;

        if (!token && req.headers?.authorization) {
            const authHeader = req.headers.authorization;
            if (authHeader.startsWith('Bearer ')) {
                token = authHeader.slice(7).trim();
            }
        }

        if (!token && req.cookies?.token) {
            token = req.cookies.token;
        }

        if (!token && req.query?.token) {
            token = req.query.token;
        }

        console.log('[SSO] SSO login request received');
        console.log('[SSO] Token present:', !!token);
        console.log('[SSO] SSO_JWKS_URL configured:', !!process.env.SSO_JWKS_URL);
        
        if (!token) {
            console.log('[SSO] Error: No token provided');
            return res.status(400).json({ 
                success: false,
                msg: 'SSO token is required' 
            });
        }

        // Check if SSO is configured
        if (!process.env.SSO_JWKS_URL) {
            console.log('[SSO] Error: SSO not configured - SSO_JWKS_URL missing');
            console.log('[SSO] Please add SSO_JWKS_URL=http://sso.bylinelms.com/.well-known/jwks.json to your .env file');
            return res.status(400).json({ 
                success: false,
                msg: 'SSO authentication is not configured. Please set SSO_JWKS_URL in environment variables.',
                hint: 'Add SSO_JWKS_URL=http://localhost:3003/.well-known/jwks.json to your .env file'
            });
        }

        // Initialize SSO verification
        let ssoVerification;
        try {
            const SSOVerification = require('../utils/ssoVerification');
            const SSO_CONFIG = {
                issuer: process.env.SSO_ISSUER || 'sso-portal',
                audience: process.env.SSO_AUDIENCE || 'sso-apps'
            };
            ssoVerification = new SSOVerification(SSO_CONFIG);
        } catch (initError) {
            console.error('[SSO] Failed to initialize SSO verification:', initError.message);
            return res.status(500).json({ 
                success: false,
                msg: 'SSO service initialization failed: ' + initError.message 
            });
        }

        // Verify the SSO token
        console.log('[SSO] Verifying SSO token...');
        let decoded;
        try {
            decoded = await ssoVerification.verifyToken(token);
            console.log('[SSO] Token verified successfully');
        } catch (verifyError) {
            console.error('[SSO] Token verification failed:', verifyError.message);
            console.error('[SSO] Error stack:', verifyError.stack);
            return res.status(401).json({ 
                success: false,
                msg: 'SSO token verification failed: ' + verifyError.message 
            });
        }

        // Extract email from token - use decoded.email only
        const email = decoded.email;
        
        if (!email) {
            console.error('[SSO] Missing email in token claims, rejecting login.');
            return res.status(400).json({ 
                success: false,
                message: 'Invalid SSO token: missing email.' 
            });
        }

        // Search in DB strictly by email - EXACT match only
        console.log(`[SSO] Looking up user with email: ${email}`);
        const existingUser = await User.findOne({ email });

        if (!existingUser) {
            console.log(`[SSO] Login failed: user email not found in IT Management DB: ${email}`);
            return res.status(401).json({
                success: false,
                message: 'SSO login failed: No matching account in IT Management system'
            });
        }

        // Login using ONLY the local DB user data
        // Ignore all token roles (role, roles, appRole, ssoRole, etc.)
        console.log(`[SSO] Login allowed for existing user: ${existingUser.email} with role: ${existingUser.role}`);

        // Generate JWT token for the app using ONLY database user data
        const payload = { 
            user: { 
                id: existingUser._id, 
                role: existingUser.role 
            } 
        };
        const appToken = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRE || '8h' });

        // Set cookie
        const options = {
            httpOnly: true,
            expires: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days
            secure: process.env.NODE_ENV === 'production'
        };

        console.log(`✅ SSO Login successful: ${existingUser.email}`);

        res.status(200)
           .cookie(AUTH_COOKIE_NAME, appToken, options)
           .json({
               success: true,
               user: {
                   id: existingUser._id,
                   name: existingUser.name,
                   email: existingUser.email,
                   role: existingUser.role,
                   employeeId: existingUser.employeeId || null
               }
           });

    } catch (err) {
        console.error('❌ SSO Login Error:', err.message);
        res.status(401).json({ 
            success: false,
            msg: err.message || 'SSO authentication failed' 
        });
    }
});

module.exports = router;