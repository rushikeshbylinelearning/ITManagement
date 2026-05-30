// middleware/auth.js

const jwt = require('jsonwebtoken');
const User = require('../models/User');
const AUTH_COOKIE_NAME = 'itm_token';

// Middleware to protect routes by verifying JWT from cookie
const protect = async (req, res, next) => {
    let token;

    if (req.cookies && req.cookies[AUTH_COOKIE_NAME]) {
        token = req.cookies[AUTH_COOKIE_NAME];
    } else if (req.cookies && req.cookies.token) {
        // Backward compatibility with old cookie name
        token = req.cookies.token;
    }

    // Make sure token exists
    if (!token) {
        return res.status(401).json({ msg: 'Not authorized, no token provided' });
    }

    try {
        // Verify token
        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        // Attach user to the request object, excluding the password
        req.user = await User.findById(decoded.user.id).select('-password');
        
        if(!req.user) {
            return res.status(401).json({ msg: 'Not authorized, user not found' });
        }

        next(); // Proceed to the next middleware or route handler
    } catch (err) {
        console.error('Token verification failed:', err.message);
        return res.status(401).json({ msg: 'Not authorized, token failed' });
    }
};

// Middleware to authorize based on user roles
const authorize = (...roles) => {
    return (req, res, next) => {
        if (!req.user || !roles.includes(req.user.role)) {
            return res.status(403).json({ 
                msg: `Forbidden: User role '${req.user.role}' is not authorized to access this route.`
            });
        }
        next();
    };
};

module.exports = { protect, authorize };