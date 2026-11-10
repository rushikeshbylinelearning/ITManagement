const express = require('express');
const router = express.Router();
const User = require('../models/User');
const {
  auth,
  authLimiter,
  generateToken,
  setAuthCookie,
  clearAuthCookie,
} = require('../middleware');
const { validateRequired, isValidEmail } = require('../utils');

/**
 * Auth routes (public)
 * Base path: /api/auth
 */

/**
 * @route   POST /api/auth/register
 * @desc    Register new user
 * @access  Public
 */
router.post('/register', authLimiter, async (req, res) => {
  try {
    const { name, email, password, department, phone } = req.body;
    
    // Validate required fields
    const validation = validateRequired(['name', 'email', 'password'], req.body);
    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        msg: validation.message,
      });
    }
    
    // Validate email format
    if (!isValidEmail(email)) {
      return res.status(400).json({
        success: false,
        msg: 'Invalid email format',
      });
    }
    
    // Check if user already exists
    const existingUser = await User.findOne({ email: email.toLowerCase() });
    if (existingUser) {
      return res.status(400).json({
        success: false,
        msg: 'User with this email already exists',
      });
    }
    
    // Create user
    const user = new User({
      name,
      email: email.toLowerCase(),
      password,
      department,
      phone,
      ssoProvider: 'local',
    });
    
    await user.save();
    
    // Generate token
    const token = generateToken(user._id);
    setAuthCookie(res, token);
    
    res.status(201).json({
      success: true,
      msg: 'Registration successful',
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        department: user.department,
      },
      token,
    });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({
      success: false,
      msg: 'Registration failed',
      error: error.message,
    });
  }
});

/**
 * @route   POST /api/auth/login
 * @desc    Login user with credentials
 * @access  Public
 */
router.post('/login', authLimiter, async (req, res) => {
  try {
    const { identifier, email, password } = req.body;
    const loginIdentifier = String(identifier || email || '').trim();
    
    // Validate required fields
    if (!loginIdentifier || !password) {
      return res.status(400).json({
        success: false,
        msg: 'Email or Reference Code and password are required',
      });
    }
    
    // Find user with password field
    const user = await User.findOne({
      $or: [
        { email: loginIdentifier.toLowerCase() },
        { referenceCode: loginIdentifier.toUpperCase() },
      ],
    }).select('+password');
    
    if (!user) {
      return res.status(401).json({
        success: false,
        msg: 'Invalid credentials',
      });
    }
    
    // Check if account is active
    if (!user.isActive) {
      return res.status(403).json({
        success: false,
        msg: 'Account is inactive. Please contact administrator.',
      });
    }
    
    // Check password
    const isMatch = await user.comparePassword(password);
    
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        msg: 'Invalid credentials',
      });
    }
    
    // Update last login
    user.lastLogin = new Date();
    user.loginCount = (user.loginCount || 0) + 1;
    await user.save();
    
    // Generate token
    const token = generateToken(user._id);
    setAuthCookie(res, token);
    
    res.json({
      success: true,
      msg: 'Login successful',
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        referenceCode: user.referenceCode,
        role: user.role,
        department: user.department,
        shift: user.shift,
      },
      token,
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({
      success: false,
      msg: 'Login failed',
      error: error.message,
    });
  }
});

/**
 * @route   POST /api/auth/logout
 * @desc    Logout user
 * @access  Private
 */
router.post('/logout', auth, (req, res) => {
  try {
    clearAuthCookie(res);
    
    res.json({
      success: true,
      msg: 'Logout successful',
    });
  } catch (error) {
    console.error('Logout error:', error);
    res.status(500).json({
      success: false,
      msg: 'Logout failed',
    });
  }
});

/**
 * @route   GET /api/auth/me
 * @desc    Get current user
 * @access  Private
 */
router.get('/me', auth, async (req, res) => {
  try {
    const user = await User.findById(req.user._id)
      .select('-password')
      .populate('currentBreakSession');
    
    if (!user) {
      return res.status(404).json({
        success: false,
        msg: 'User not found',
      });
    }
    
    res.json({
      success: true,
      user,
    });
  } catch (error) {
    console.error('Get current user error:', error);
    res.status(500).json({
      success: false,
      msg: 'Failed to get user data',
    });
  }
});

/**
 * @route   GET /api/auth/session
 * @desc    Check session validity
 * @access  Public (returns user if valid token)
 */
router.get('/session', async (req, res) => {
  try {
    let token = req.header('Authorization');
    
    if (token && token.startsWith('Bearer ')) {
      token = token.replace('Bearer ', '');
    } else if (req.cookies && req.cookies.token) {
      token = req.cookies.token;
    }
    
    if (!token) {
      return res.json({
        success: false,
        authenticated: false,
      });
    }
    
    const jwt = require('jsonwebtoken');
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select('-password');
    
    if (!user || !user.isActive) {
      return res.json({
        success: false,
        authenticated: false,
      });
    }
    
    res.json({
      success: true,
      authenticated: true,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        referenceCode: user.referenceCode,
        role: user.role,
        department: user.department,
        shift: user.shift,
        isOnBreak: user.isOnBreak,
      },
    });
  } catch (error) {
    res.json({
      success: false,
      authenticated: false,
    });
  }
});

/**
 * @route   PUT /api/auth/profile
 * @desc    Update user profile
 * @access  Private
 */
router.put('/profile', auth, async (req, res) => {
  try {
    const { name, phone, department, bio } = req.body;
    
    const user = await User.findById(req.user._id);
    
    if (!user) {
      return res.status(404).json({
        success: false,
        msg: 'User not found',
      });
    }
    
    // Update fields
    if (name) user.name = name;
    if (phone) user.phone = phone;
    if (department) user.department = department;
    if (bio !== undefined) user.bio = bio;
    
    await user.save();
    
    res.json({
      success: true,
      msg: 'Profile updated successfully',
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        referenceCode: user.referenceCode,
        phone: user.phone,
        department: user.department,
        bio: user.bio,
      },
    });
  } catch (error) {
    console.error('Update profile error:', error);
    res.status(500).json({
      success: false,
      msg: 'Failed to update profile',
    });
  }
});

/**
 * @route   PUT /api/auth/change-password
 * @desc    Change user password
 * @access  Private
 */
router.put('/change-password', auth, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    
    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        msg: 'Current password and new password are required',
      });
    }
    
    if (newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        msg: 'Password must be at least 6 characters',
      });
    }
    
    const user = await User.findById(req.user._id).select('+password');
    
    // Verify current password
    const isMatch = await user.comparePassword(currentPassword);
    
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        msg: 'Current password is incorrect',
      });
    }
    
    // Update password
    user.password = newPassword;
    await user.save();
    
    res.json({
      success: true,
      msg: 'Password changed successfully',
    });
  } catch (error) {
    console.error('Change password error:', error);
    res.status(500).json({
      success: false,
      msg: 'Failed to change password',
    });
  }
});

module.exports = router;
