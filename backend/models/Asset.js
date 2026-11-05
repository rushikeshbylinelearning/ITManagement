const mongoose = require('mongoose');

const assetSchema = new mongoose.Schema(
  {
    assetId: {
      type: String,
      required: [true, 'Asset ID is required'],
      unique: true,
      trim: true,
      uppercase: true,
    },
    name: {
      type: String,
      required: [true, 'Asset name is required'],
      trim: true,
    },
    category: {
      type: String,
      required: [true, 'Category is required'],
      enum: ['computer', 'laptop', 'monitor', 'printer', 'network', 'mobile', 'peripheral', 'other'],
    },
    deviceTypeRef: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DeviceType',
    },
    type: {
      type: String,
      trim: true,
    },
    brand: {
      type: String,
      trim: true,
    },
    model: {
      type: String,
      trim: true,
    },
    serialNumber: {
      type: String,
      trim: true,
      sparse: true,
    },
    specifications: {
      type: Map,
      of: String,
    },
    status: {
      type: String,
      enum: ['available', 'assigned', 'maintenance', 'retired', 'lost', 'damaged'],
      default: 'available',
    },
    condition: {
      type: String,
      enum: ['excellent', 'good', 'fair', 'poor'],
      default: 'good',
    },
    // Assignment
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    assignedDate: {
      type: Date,
    },
    location: {
      type: String,
      trim: true,
    },
    // System association
    system: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ITSystem',
    },
    // Purchase & Warranty
    purchaseDate: {
      type: Date,
    },
    purchasePrice: {
      type: Number,
      min: 0,
    },
    vendor: {
      type: String,
      trim: true,
    },
    warrantyExpiry: {
      type: Date,
    },
    // QR Code
    qrCode: {
      type: String, // Path to QR code image
    },
    qrCodeData: {
      type: String, // Encoded data in QR
    },
    // Notes & Documentation
    notes: {
      type: String,
      maxlength: 2000,
    },
    tags: [
      {
        type: String,
        trim: true,
      },
    ],
    // Metadata
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    lastMaintenanceDate: {
      type: Date,
    },
    nextMaintenanceDate: {
      type: Date,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Indexes
assetSchema.index({ assetId: 1 });
assetSchema.index({ status: 1, category: 1 });
assetSchema.index({ assignedTo: 1 });
assetSchema.index({ system: 1 });
assetSchema.index({ qrCodeData: 1 });
assetSchema.index({ serialNumber: 1 });
assetSchema.index({ deviceTypeRef: 1 }, { sparse: true });

// Virtual for maintenance status
assetSchema.virtual('isUnderWarranty').get(function () {
  if (!this.warrantyExpiry) return false;
  return new Date() < this.warrantyExpiry;
});

// Virtual for days since assignment
assetSchema.virtual('daysAssigned').get(function () {
  if (!this.assignedDate) return 0;
  const diff = Date.now() - this.assignedDate.getTime();
  return Math.floor(diff / (1000 * 60 * 60 * 24));
});

module.exports = mongoose.model('Asset', assetSchema);
