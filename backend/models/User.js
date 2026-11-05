const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email'],
    },
    password: {
      type: String,
      required: function() {
        // Password not required for SSO users
        return !this.ssoId;
      },
      minlength: [6, 'Password must be at least 6 characters'],
      select: false, // Don't return password by default
    },
    role: {
      type: String,
      enum: ['user', 'admin', 'manager', 'technician', 'super_admin', 'viewer'],
      default: 'user',
    },
    department: {
      type: String,
      trim: true,
    },
    phone: {
      type: String,
      trim: true,
    },
    employeeId: {
      type: String,
      trim: true,
      sparse: true,
    },
    referenceCode: {
      type: String,
      trim: true,
      uppercase: true,
      unique: true,
      sparse: true,
    },
    // SSO integration
    ssoId: {
      type: String,
      sparse: true,
      unique: true,
    },
    ssoProvider: {
      type: String,
      enum: ['byline-sso', 'local'],
      default: 'local',
    },
    lastSSOLogin: {
      type: Date,
    },
    // Status
    isActive: {
      type: Boolean,
      default: true,
    },
    isVerified: {
      type: Boolean,
      default: false,
    },
    shift: {
      type: String,
      enum: ['morning', 'afternoon', 'night', 'flexible'],
      default: 'flexible',
    },
    // Profile
    avatar: {
      type: String,
    },
    bio: {
      type: String,
      maxlength: 500,
    },
    // Metadata
    lastLogin: {
      type: Date,
    },
    loginCount: {
      type: Number,
      default: 0,
    },
    passwordChangedAt: {
      type: Date,
    },
    passwordResetToken: {
      type: String,
      select: false,
    },
    passwordResetExpires: {
      type: Date,
      select: false,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Index for performance
userSchema.index({ email: 1 });
userSchema.index({ ssoId: 1 });
userSchema.index({ employeeId: 1 });
userSchema.index({ referenceCode: 1 });
userSchema.index({ isActive: 1, role: 1 });

// Hash password before saving
userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  
  // Don't hash if no password (SSO users)
  if (!this.password) return next();
  
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

// Update passwordChangedAt on password change
userSchema.pre('save', function (next) {
  if (!this.isModified('password') || this.isNew) return next();
  
  this.passwordChangedAt = Date.now() - 1000; // Subtract 1s to ensure JWT is created after
  next();
});

// Instance method to check password
userSchema.methods.comparePassword = async function (candidatePassword) {
  if (!this.password) return false;
  return await bcrypt.compare(candidatePassword, this.password);
};

// Instance method to check if password changed after JWT issued
userSchema.methods.changedPasswordAfter = function (JWTTimestamp) {
  if (this.passwordChangedAt) {
    const changedTimestamp = parseInt(this.passwordChangedAt.getTime() / 1000, 10);
    return JWTTimestamp < changedTimestamp;
  }
  return false;
};

// Virtual for assigned assets
userSchema.virtual('assignedAssets', {
  ref: 'Asset',
  localField: '_id',
  foreignField: 'assignedTo',
});

// Virtual for assigned systems
userSchema.virtual('assignedSystems', {
  ref: 'ITSystem',
  localField: '_id',
  foreignField: 'assignedTo',
});

module.exports = mongoose.model('User', userSchema);
