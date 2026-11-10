const mongoose = require('mongoose');

const announcementSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Title is required'],
      trim: true,
      maxlength: 200,
    },
    content: {
      type: String,
      required: [true, 'Content is required'],
      maxlength: 5000,
    },
    type: {
      type: String,
      enum: ['info', 'warning', 'alert', 'success', 'maintenance'],
      default: 'info',
    },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high', 'critical'],
      default: 'medium',
    },
    // Visibility
    isActive: {
      type: Boolean,
      default: true,
    },
    startDate: {
      type: Date,
      default: Date.now,
    },
    endDate: {
      type: Date,
    },
    // Targeting
    targetAudience: {
      type: String,
      enum: ['all', 'admins', 'managers', 'technicians', 'users', 'specific-departments'],
      default: 'all',
    },
    targetDepartments: [String],
    // Display options
    isPinned: {
      type: Boolean,
      default: false,
    },
    showOnDashboard: {
      type: Boolean,
      default: true,
    },
    showOnLogin: {
      type: Boolean,
      default: false,
    },
    requireAcknowledgment: {
      type: Boolean,
      default: false,
    },
    // Acknowledgments tracking
    acknowledgedBy: [
      {
        user: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User',
        },
        acknowledgedAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],
    // Attachments
    attachments: [
      {
        filename: String,
        path: String,
        uploadedAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],
    // Links
    actionLink: {
      text: String,
      url: String,
    },
    // Metadata
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    viewCount: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

// Indexes
announcementSchema.index({ isActive: 1, startDate: -1 });
announcementSchema.index({ endDate: 1, isActive: 1 });
announcementSchema.index({ isPinned: 1, priority: -1 });

// Auto-deactivate expired announcements
announcementSchema.pre('save', function (next) {
  if (this.endDate && new Date() > this.endDate) {
    this.isActive = false;
  }
  next();
});

// Virtual for acknowledgment count
announcementSchema.virtual('acknowledgmentCount').get(function () {
  return this.acknowledgedBy ? this.acknowledgedBy.length : 0;
});

module.exports = mongoose.model('Announcement', announcementSchema);
