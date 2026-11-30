const mongoose = require('mongoose');

const allocationSchema = new mongoose.Schema(
  {
    allocationId: {
      type: String,
      unique: true,
      trim: true,
      uppercase: true,
    },
    // What is being allocated
    itemType: {
      type: String,
      required: true,
      enum: ['asset', 'system', 'inventory', 'hr-inventory', 'workstation'],
    },
    item: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      refPath: 'itemModel',
    },
    itemModel: {
      type: String,
      required: true,
      enum: ['Asset', 'ITSystem', 'InventoryItem', 'HRInventoryItem'],
    },
    itemName: {
      type: String, // Cached for quick access
      trim: true,
    },
    itemCode: {
      type: String, // Cached for quick access
      trim: true,
    },
    // Who is receiving it
    allocatedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    allocatedToName: {
      type: String, // Cached
    },
    // When
    allocationDate: {
      type: Date,
      default: Date.now,
    },
    expectedReturnDate: {
      type: Date,
    },
    actualReturnDate: {
      type: Date,
    },
    // Status
    status: {
      type: String,
      enum: [
        'active',
        'returned',
        'overdue',
        'cancelled',
        'transferred',
        'partial-return',
        'replaced',
      ],
      default: 'active',
    },
    // Quantity (for inventory items)
    quantity: {
      type: Number,
      min: 1,
      default: 1,
    },
    // Details
    purpose: {
      type: String,
      maxlength: 500,
    },
    notes: {
      type: String,
      maxlength: 1000,
    },
    returnNotes: {
      type: String,
      maxlength: 1000,
    },
    condition: {
      atAllocation: {
        type: String,
        enum: ['new', 'excellent', 'good', 'fair', 'poor'],
      },
      atReturn: {
        type: String,
        enum: ['excellent', 'good', 'fair', 'poor', 'damaged'],
      },
    },
    // Approval workflow
    requiresApproval: {
      type: Boolean,
      default: false,
    },
    approvalStatus: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'approved',
    },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    approvalDate: {
      type: Date,
    },
    // Metadata
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    returnedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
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
    // Groups component allocations that came from one Excel employee row
    importRowKey: {
      type: String,
      trim: true,
      index: true,
    },
    componentKind: {
      type: String,
      trim: true,
      lowercase: true,
    },
    // Snapshot of the Excel Asset Allocation row (Device ID, makes, serials, specs)
    sourceDetails: {
      type: Map,
      of: String,
    },
    acknowledgedAt: Date,
    acknowledgedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    acknowledgementNotes: {
      type: String,
      maxlength: 1000,
    },
    checklist: [
      {
        kind: {
          type: String,
          enum: ['component', 'accessory', 'software'],
        },
        label: String,
        expected: String,
        verified: {
          type: Boolean,
          default: false,
        },
        notes: String,
      },
    ],
  },
  {
    timestamps: true,
  }
);

// Indexes
allocationSchema.index({ allocatedTo: 1, status: 1 });
allocationSchema.index({ item: 1, itemModel: 1 });
allocationSchema.index({ status: 1, allocationDate: -1 });
allocationSchema.index({ expectedReturnDate: 1, status: 1 });
allocationSchema.index({ importSource: 1, sourceRow: 1 });

// Auto-generate a collision-resistant allocation ID.
allocationSchema.pre('save', function (next) {
  if (this.isNew && !this.allocationId) {
    this.allocationId = `ALLOC-${String(this._id).slice(-12).toUpperCase()}`;
  }
  
  // Check if overdue
  if (this.status === 'active' && this.expectedReturnDate && new Date() > this.expectedReturnDate) {
    this.status = 'overdue';
  }
  
  next();
});

module.exports = mongoose.model('Allocation', allocationSchema);
