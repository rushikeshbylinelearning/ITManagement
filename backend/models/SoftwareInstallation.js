const mongoose = require('mongoose');
const {
  LICENCE_TYPES,
  INSTALLATION_STATUSES,
} = require('../utils/workstationConstants');

const softwareInstallationSchema = new mongoose.Schema(
  {
    softwareId: {
      type: String,
      unique: true,
      trim: true,
      uppercase: true,
    },
    name: {
      type: String,
      required: [true, 'Software name is required'],
      trim: true,
    },
    edition: {
      type: String,
      trim: true,
    },
    version: {
      type: String,
      trim: true,
    },
    licenceType: {
      type: String,
      enum: LICENCE_TYPES,
      default: 'other',
    },
    assignmentType: {
      type: String,
      enum: ['device', 'user'],
      default: 'device',
    },
    workstation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ITSystem',
    },
    asset: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Asset',
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    installationStatus: {
      type: String,
      enum: INSTALLATION_STATUSES,
      default: 'installed',
    },
    expiryDate: Date,
    renewalDate: Date,
    licenceKeyHash: {
      type: String,
      select: false,
    },
    licenceKeyLast4: {
      type: String,
      trim: true,
      maxlength: 4,
    },
    notes: {
      type: String,
      maxlength: 1000,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
  }
);

softwareInstallationSchema.index({ workstation: 1, name: 1 });
softwareInstallationSchema.index({ asset: 1 });
softwareInstallationSchema.index({ assignedTo: 1 });
softwareInstallationSchema.index({ installationStatus: 1, expiryDate: 1 });

softwareInstallationSchema.pre('save', function (next) {
  if (this.isNew && !this.softwareId) {
    this.softwareId = `SW-${String(this._id).slice(-10).toUpperCase()}`;
  }
  next();
});

module.exports = mongoose.model('SoftwareInstallation', softwareInstallationSchema);
