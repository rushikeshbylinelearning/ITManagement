const mongoose = require('mongoose');

const componentTypeSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Component type name is required'],
      unique: true,
      trim: true,
    },
    category: {
      type: String,
      required: [true, 'Category is required'],
      trim: true,
    },
    description: {
      type: String,
      maxlength: 500,
    },
    icon: {
      type: String, // Icon name or path
    },
    // Classification
    isActive: {
      type: Boolean,
      default: true,
    },
    sortOrder: {
      type: Number,
      default: 0,
    },
    // Metadata
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
  }
);

// Indexes
componentTypeSchema.index({ category: 1, sortOrder: 1 });
componentTypeSchema.index({ isActive: 1 });

module.exports = mongoose.model('ComponentType', componentTypeSchema);
