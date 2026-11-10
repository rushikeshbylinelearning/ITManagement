const mongoose = require('mongoose');

const attendanceLogSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    date: {
      type: Date,
      required: true,
    },
    // Clock in/out
    clockIn: {
      type: Date,
      required: true,
    },
    clockOut: {
      type: Date,
    },
    // Shift information
    shift: {
      type: String,
      enum: ['morning', 'afternoon', 'night', 'flexible'],
      required: true,
    },
    scheduledStart: {
      type: Date,
    },
    scheduledEnd: {
      type: Date,
    },
    // Status
    status: {
      type: String,
      enum: ['present', 'late', 'early-departure', 'absent', 'on-leave', 'half-day'],
      default: 'present',
    },
    // Duration
    totalHours: {
      type: Number, // In hours
    },
    breakDuration: {
      type: Number, // In minutes
    },
    workDuration: {
      type: Number, // In minutes (totalHours * 60 - breakDuration)
    },
    // Location
    location: {
      type: String,
      trim: true,
    },
    // IP tracking (optional)
    clockInIP: {
      type: String,
    },
    clockOutIP: {
      type: String,
    },
    // Notes
    notes: {
      type: String,
      maxlength: 500,
    },
    // Validation flags
    isLate: {
      type: Boolean,
      default: false,
    },
    lateByMinutes: {
      type: Number,
      default: 0,
    },
    isEarlyDeparture: {
      type: Boolean,
      default: false,
    },
    earlyByMinutes: {
      type: Number,
      default: 0,
    },
    // Approval
    requiresApproval: {
      type: Boolean,
      default: false,
    },
    isApproved: {
      type: Boolean,
      default: true,
    },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
  }
);

// Indexes
attendanceLogSchema.index({ user: 1, date: -1 });
attendanceLogSchema.index({ date: 1, shift: 1 });
attendanceLogSchema.index({ status: 1, date: -1 });

// Calculate durations on save
attendanceLogSchema.pre('save', function (next) {
  if (this.clockIn && this.clockOut) {
    const diff = this.clockOut - this.clockIn;
    this.totalHours = parseFloat((diff / (1000 * 60 * 60)).toFixed(2));
    
    // Calculate work duration
    const totalMinutes = Math.floor(diff / (1000 * 60));
    this.workDuration = totalMinutes - (this.breakDuration || 0);
  }
  
  // Check if late
  if (this.scheduledStart && this.clockIn) {
    const diff = this.clockIn - this.scheduledStart;
    if (diff > 0) {
      this.isLate = true;
      this.lateByMinutes = Math.floor(diff / (1000 * 60));
      if (this.status === 'present') {
        this.status = 'late';
      }
    }
  }
  
  // Check if early departure
  if (this.scheduledEnd && this.clockOut) {
    const diff = this.scheduledEnd - this.clockOut;
    if (diff > 0) {
      this.isEarlyDeparture = true;
      this.earlyByMinutes = Math.floor(diff / (1000 * 60));
      if (this.status === 'present' || this.status === 'late') {
        this.status = 'early-departure';
      }
    }
  }
  
  next();
});

module.exports = mongoose.model('AttendanceLog', attendanceLogSchema);
