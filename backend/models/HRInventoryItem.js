const mongoose = require('mongoose');

const hrInventoryItemSchema = new mongoose.Schema(
  {
    itemCode: {
      type: String,
      required: [true, 'Item code is required'],
      unique: true,
      trim: true,
      uppercase: true,
    },
    name: {
      type: String,
      required: [true, 'Item name is required'],
      trim: true,
    },
    category: {
      type: String,
      required: [true, 'Category is required'],
      enum: ['furniture', 'office-supplies', 'safety-equipment', 'uniforms', 'badges', 'documents', 'other'],
    },
    subcategory: {
      type: String,
      trim: true,
    },
    description: {
      type: String,
      maxlength: 1000,
    },
    // Quantity & Stock
    quantity: {
      type: Number,
      required: [true, 'Quantity is required'],
      min: 0,
      default: 0,
    },
    minStockLevel: {
      type: Number,
      min: 0,
      default: 5,
    },
    unit: {
      type: String,
      enum: ['piece', 'box', 'set', 'pack', 'roll', 'ream'],
      default: 'piece',
    },
    // Assignment tracking
    assignedQuantity: {
      type: Number,
      min: 0,
      default: 0,
    },
    availableQuantity: {
      type: Number,
      min: 0,
      default: 0,
    },
    // Location
    location: {
      type: String,
      trim: true,
    },
    storage: {
      type: String,
      trim: true,
    },
    // Status
    status: {
      type: String,
      enum: ['available', 'low-stock', 'out-of-stock', 'discontinued'],
      default: 'available',
    },
    condition: {
      type: String,
      enum: ['new', 'good', 'fair', 'needs-replacement'],
      default: 'new',
    },
    // Supplier & Pricing
    supplier: {
      type: String,
      trim: true,
    },
    unitPrice: {
      type: Number,
      min: 0,
    },
    totalValue: {
      type: Number,
      min: 0,
    },
    // Tracking
    lastRestockDate: {
      type: Date,
    },
    lastRestockQuantity: {
      type: Number,
    },
    // Metadata
    notes: {
      type: String,
      maxlength: 1000,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    requiresApproval: {
      type: Boolean,
      default: false,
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

// Indexes
hrInventoryItemSchema.index({ itemCode: 1 });
hrInventoryItemSchema.index({ category: 1 });
hrInventoryItemSchema.index({ status: 1 });

// Auto-update status and available quantity
hrInventoryItemSchema.pre('save', function (next) {
  // Calculate available quantity
  this.availableQuantity = this.quantity - (this.assignedQuantity || 0);
  
  // Update status
  if (this.availableQuantity === 0) {
    this.status = 'out-of-stock';
  } else if (this.availableQuantity <= this.minStockLevel) {
    this.status = 'low-stock';
  } else {
    this.status = 'available';
  }
  
  // Calculate total value
  if (this.unitPrice && this.quantity) {
    this.totalValue = this.unitPrice * this.quantity;
  }
  
  next();
});

module.exports = mongoose.model('HRInventoryItem', hrInventoryItemSchema);
