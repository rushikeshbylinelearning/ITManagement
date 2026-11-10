const mongoose = require('mongoose');

const itSystemSchema = new mongoose.Schema(
  {
    systemId: {
      type: String,
      required: [true, 'System ID is required'],
      unique: true,
      trim: true,
      uppercase: true,
    },
    workstationId: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
      uppercase: true,
    },
    name: {
      type: String,
      required: [true, 'System name is required'],
      trim: true,
    },
    externalDeviceId: {
      type: String,
      trim: true,
      sparse: true,
    },
    serialNumber: {
      type: String,
      trim: true,
    },
    manufacturer: {
      type: String,
      trim: true,
    },
    model: {
      type: String,
      trim: true,
    },
    description: {
      type: String,
      maxlength: 2000,
    },
    type: {
      type: String,
      required: [true, 'System type is required'],
      enum: ['desktop', 'laptop', 'server', 'workstation', 'mobile', 'tablet', 'other'],
    },
    // Assignment
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    assignedDate: {
      type: Date,
    },
    department: {
      type: String,
      trim: true,
    },
    location: {
      type: String,
      trim: true,
    },
    // Status
    status: {
      type: String,
      enum: ['active', 'inactive', 'maintenance', 'retired', 'pending'],
      default: 'pending',
    },
    condition: {
      type: String,
      enum: ['excellent', 'good', 'fair', 'poor'],
      default: 'good',
    },
    // Components (serialized assets linked to this workstation kit)
    components: [
      {
        asset: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'Asset',
        },
        componentType: {
          type: String,
          trim: true,
        },
        hardwareRole: {
          type: String,
          trim: true,
        },
        condition: {
          type: String,
          enum: ['excellent', 'good', 'fair', 'poor', 'damaged'],
          default: 'good',
        },
        status: {
          type: String,
          enum: ['active', 'returned', 'replaced', 'missing', 'damaged', 'under-repair'],
          default: 'active',
        },
        notes: {
          type: String,
          maxlength: 500,
        },
        addedDate: {
          type: Date,
          default: Date.now,
        },
        returnedDate: Date,
      },
    ],
    accessories: [
      {
        inventoryItem: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'InventoryItem',
        },
        accessoryType: {
          type: String,
          trim: true,
        },
        quantity: {
          type: Number,
          min: 1,
          default: 1,
        },
        condition: {
          type: String,
          enum: ['excellent', 'good', 'fair', 'poor', 'damaged'],
          default: 'good',
        },
        status: {
          type: String,
          enum: ['active', 'returned', 'replaced', 'missing', 'damaged', 'under-repair'],
          default: 'active',
        },
        notes: {
          type: String,
          maxlength: 500,
        },
        addedDate: {
          type: Date,
          default: Date.now,
        },
      },
    ],
    // Specifications
    specifications: {
      processor: String,
      ram: String,
      storage: String,
      gpu: String,
      os: String,
      networkInterface: String,
    },
    // QR Code
    qrCode: {
      type: String, // Path to QR code image
    },
    qrCodeData: {
      type: String, // Encoded data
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
    invoiceNumber: {
      type: String,
      trim: true,
    },
    invoiceDate: {
      type: Date,
    },
    warrantyYears: {
      type: Number,
      min: 0,
    },
    warrantyExpiry: {
      type: Date,
    },
    // Maintenance
    lastMaintenanceDate: {
      type: Date,
    },
    nextMaintenanceDate: {
      type: Date,
    },
    maintenanceNotes: {
      type: String,
      maxlength: 2000,
    },
    // Network
    ipAddress: {
      type: String,
      trim: true,
    },
    macAddress: {
      type: String,
      trim: true,
    },
    hostname: {
      type: String,
      trim: true,
    },
    // Metadata
    notes: {
      type: String,
      maxlength: 2000,
    },
    tags: [String],
    sourceDetails: {
      type: Map,
      of: String,
    },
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
    sourceRow: {
      type: Number,
      min: 1,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Indexes
itSystemSchema.index({ systemId: 1 });
itSystemSchema.index({ workstationId: 1 });
itSystemSchema.index({ status: 1, type: 1 });
itSystemSchema.index({ assignedTo: 1 });
itSystemSchema.index({ qrCodeData: 1 });
itSystemSchema.index({ externalDeviceId: 1 });
itSystemSchema.index({ importSource: 1, sourceRow: 1 });
itSystemSchema.index({ 'components.asset': 1 });
itSystemSchema.index({ 'components.status': 1 });
itSystemSchema.index({ location: 1, status: 1 });

// Virtual for warranty status
itSystemSchema.virtual('isUnderWarranty').get(function () {
  if (!this.warrantyExpiry) return false;
  return new Date() < this.warrantyExpiry;
});

// Virtual for component count
itSystemSchema.virtual('componentCount').get(function () {
  return this.components ? this.components.length : 0;
});

module.exports = mongoose.model('ITSystem', itSystemSchema);
