const mongoose = require('mongoose');

/**
 * Shared or per-user software / service logins imported from the
 * "Account / Login ID / Expiry / Subscription Type / Allocated to" sheet.
 *
 * Passwords are intentionally NOT stored in the application. The import
 * ignores the Password column entirely, and this schema has no password field.
 */
const softwareAccountSchema = new mongoose.Schema(
  {
    srNo: {
      type: String,
      trim: true,
    },
    accountName: {
      type: String,
      required: [true, 'Account name is required'],
      trim: true,
      maxlength: 200,
    },
    loginId: {
      type: String,
      trim: true,
      default: '',
      maxlength: 200,
    },
    subscriptionType: {
      type: String,
      trim: true,
      maxlength: 100,
    },
    expiryDate: {
      type: Date,
    },
    status: {
      type: String,
      enum: ['active', 'cancelled', 'expired'],
      default: 'active',
    },
    // One login can be shared by several employees.
    allocatedTo: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    notes: {
      type: String,
      maxlength: 1000,
    },
    customFields: {
      type: Map,
      of: String,
      default: {},
    },
    // Stable key for re-importing the same sheet without duplicates.
    importKey: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
    },
    importSource: {
      type: String,
      trim: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
  }
);

softwareAccountSchema.index({ allocatedTo: 1, status: 1 });
softwareAccountSchema.index({ accountName: 1, loginId: 1 });
softwareAccountSchema.index({ expiryDate: 1 });

module.exports = mongoose.model('SoftwareAccount', softwareAccountSchema);
