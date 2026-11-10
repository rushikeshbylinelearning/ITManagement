const express = require('express');
const router = express.Router();
const path = require('path');
const {
  auth,
  upload,
  uploadImage,
  uploadDocument,
  uploadMultiple,
  handleMulterError,
  uploadLimiter,
} = require('../middleware');

/**
 * File upload routes
 * Base path: /api/upload
 */

/**
 * @route   POST /api/upload/single
 * @desc    Upload single file
 * @access  Private
 */
router.post(
  '/single',
  auth,
  uploadLimiter,
  upload.single('file'),
  handleMulterError,
  (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({
          success: false,
          msg: 'No file uploaded',
        });
      }
      
      res.json({
        success: true,
        msg: 'File uploaded successfully',
        file: {
          filename: req.file.filename,
          originalName: req.file.originalname,
          path: `/uploads/${req.file.filename}`,
          mimetype: req.file.mimetype,
          size: req.file.size,
        },
      });
    } catch (error) {
      console.error('File upload error:', error);
      res.status(500).json({
        success: false,
        msg: 'File upload failed',
      });
    }
  }
);

/**
 * @route   POST /api/upload/image
 * @desc    Upload single image
 * @access  Private
 */
router.post(
  '/image',
  auth,
  uploadLimiter,
  uploadImage.single('image'),
  handleMulterError,
  (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({
          success: false,
          msg: 'No image uploaded',
        });
      }
      
      res.json({
        success: true,
        msg: 'Image uploaded successfully',
        file: {
          filename: req.file.filename,
          originalName: req.file.originalname,
          path: `/uploads/${req.file.filename}`,
          url: `${req.protocol}://${req.get('host')}/uploads/${req.file.filename}`,
          mimetype: req.file.mimetype,
          size: req.file.size,
        },
      });
    } catch (error) {
      console.error('Image upload error:', error);
      res.status(500).json({
        success: false,
        msg: 'Image upload failed',
      });
    }
  }
);

/**
 * @route   POST /api/upload/document
 * @desc    Upload single document
 * @access  Private
 */
router.post(
  '/document',
  auth,
  uploadLimiter,
  uploadDocument.single('document'),
  handleMulterError,
  (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({
          success: false,
          msg: 'No document uploaded',
        });
      }
      
      res.json({
        success: true,
        msg: 'Document uploaded successfully',
        file: {
          filename: req.file.filename,
          originalName: req.file.originalname,
          path: `/uploads/${req.file.filename}`,
          mimetype: req.file.mimetype,
          size: req.file.size,
        },
      });
    } catch (error) {
      console.error('Document upload error:', error);
      res.status(500).json({
        success: false,
        msg: 'Document upload failed',
      });
    }
  }
);

/**
 * @route   POST /api/upload/multiple
 * @desc    Upload multiple files
 * @access  Private
 */
router.post(
  '/multiple',
  auth,
  uploadLimiter,
  uploadMultiple.array('files', 10),
  handleMulterError,
  (req, res) => {
    try {
      if (!req.files || req.files.length === 0) {
        return res.status(400).json({
          success: false,
          msg: 'No files uploaded',
        });
      }
      
      const files = req.files.map((file) => ({
        filename: file.filename,
        originalName: file.originalname,
        path: `/uploads/${file.filename}`,
        mimetype: file.mimetype,
        size: file.size,
      }));
      
      res.json({
        success: true,
        msg: `${files.length} files uploaded successfully`,
        files,
      });
    } catch (error) {
      console.error('Multiple files upload error:', error);
      res.status(500).json({
        success: false,
        msg: 'Files upload failed',
      });
    }
  }
);

/**
 * @route   POST /api/upload/avatar
 * @desc    Upload user avatar
 * @access  Private
 */
router.post(
  '/avatar',
  auth,
  uploadLimiter,
  uploadImage.single('avatar'),
  handleMulterError,
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({
          success: false,
          msg: 'No avatar uploaded',
        });
      }
      
      const User = require('../models/User');
      const user = await User.findById(req.user._id);
      
      // Update user avatar
      user.avatar = `/uploads/${req.file.filename}`;
      await user.save();
      
      res.json({
        success: true,
        msg: 'Avatar uploaded successfully',
        avatar: user.avatar,
      });
    } catch (error) {
      console.error('Avatar upload error:', error);
      res.status(500).json({
        success: false,
        msg: 'Avatar upload failed',
      });
    }
  }
);

module.exports = router;
