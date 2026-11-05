const mongoose = require('mongoose');

const deviceTypeSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Device type name is required'],
      unique: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
    },
    icon: {
      type: String,
      trim: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    sortOrder: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Indexes
deviceTypeSchema.index({ name: 1 });
deviceTypeSchema.index({ isActive: 1 });
deviceTypeSchema.index({ sortOrder: 1 });

/**
 * Static method to get active device types sorted by sortOrder
 */
deviceTypeSchema.statics.getActiveTypes = function () {
  return this.find({ isActive: true }).sort({ sortOrder: 1 });
};

module.exports = mongoose.model('DeviceType', deviceTypeSchema);
