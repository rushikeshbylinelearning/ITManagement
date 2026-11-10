const mongoose = require('mongoose');
const crypto = require('crypto');

const registrationTokenSchema = new mongoose.Schema(
  {
    token: {
      type: String,
      required: true,
      unique: true,
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    // Token properties
    expiresAt: {
      type: Date,
      required: true,
    },
    isUsed: {
      type: Boolean,
      default: false,
    },
    usedAt: {
      type: Date,
    },
    usedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    // Invitation details
    invitedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    role: {
      type: String,
      enum: ['user', 'admin', 'manager', 'technician'],
      default: 'user',
    },
    department: {
      type: String,
      trim: true,
    },
    // Additional data
    metadata: {
      type: Map,
      of: String,
    },
    notes: {
      type: String,
      maxlength: 500,
    },
  },
  {
    timestamps: true,
  }
);

// Indexes
registrationTokenSchema.index({ token: 1 });
registrationTokenSchema.index({ email: 1 });
registrationTokenSchema.index({ expiresAt: 1, isUsed: 1 });

// Static method to generate token
registrationTokenSchema.statics.generateToken = function () {
  return crypto.randomBytes(32).toString('hex');
};

// Instance method to check if token is valid
registrationTokenSchema.methods.isValid = function () {
  return !this.isUsed && new Date() < this.expiresAt;
};

// Virtual for time remaining
registrationTokenSchema.virtual('timeRemaining').get(function () {
  if (this.isUsed) return 0;
  
  const now = new Date();
  if (now >= this.expiresAt) return 0;
  
  return this.expiresAt - now; // Milliseconds
});

module.exports = mongoose.model('RegistrationToken', registrationTokenSchema);
