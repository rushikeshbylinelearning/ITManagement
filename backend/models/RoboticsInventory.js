const mongoose = require('mongoose');

const roboticsInventorySchema = new mongoose.Schema(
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
      enum: ['robot', 'controller', 'sensor', 'actuator', 'gripper', 'vision-system', 'safety-equipment', 'spare-parts', 'tools', 'other'],
    },
    subcategory: {
      type: String,
      trim: true,
    },
    description: {
      type: String,
      maxlength: 1000,
    },
    // Technical Specs
    manufacturer: {
      type: String,
      trim: true,
    },
    model: {
      type: String,
      trim: true,
    },
    specifications: {
      type: Map,
      of: String,
    },
    technicalDocumentation: {
      type: String, // URL or file path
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
      default: 1,
    },
    unit: {
      type: String,
      enum: ['piece', 'set', 'kit', 'meter', 'kg'],
      default: 'piece',
    },
    // Assignment
    assignedTo: {
      type: String,
      trim: true, // Project or robot name
    },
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
    lab: {
      type: String,
      trim: true,
    },
    rack: {
      type: String,
      trim: true,
    },
    // Status & Condition
    status: {
      type: String,
      enum: ['available', 'assigned', 'maintenance', 'calibration', 'out-of-stock', 'retired'],
      default: 'available',
    },
    condition: {
      type: String,
      enum: ['new', 'excellent', 'good', 'fair', 'needs-repair', 'defective'],
      default: 'new',
    },
    // Calibration & Maintenance
    requiresCalibration: {
      type: Boolean,
      default: false,
    },
    lastCalibrationDate: {
      type: Date,
    },
    nextCalibrationDate: {
      type: Date,
    },
    lastMaintenanceDate: {
      type: Date,
    },
    // Supplier & Pricing
    supplier: {
      type: String,
      trim: true,
    },
    supplierContact: {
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
    purchaseDate: {
      type: Date,
    },
    warrantyExpiry: {
      type: Date,
    },
    // Compatibility
    compatibleWith: [
      {
        type: String,
        trim: true,
      },
    ],
    // Metadata
    serialNumber: {
      type: String,
      trim: true,
      sparse: true,
    },
    notes: {
      type: String,
      maxlength: 2000,
    },
    tags: [String],
    isActive: {
      type: Boolean,
      default: true,
    },
    isCritical: {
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
roboticsInventorySchema.index({ itemCode: 1 });
roboticsInventorySchema.index({ category: 1, subcategory: 1 });
roboticsInventorySchema.index({ status: 1 });
roboticsInventorySchema.index({ serialNumber: 1 });

// Auto-update calculations
roboticsInventorySchema.pre('save', function (next) {
  // Calculate available quantity
  this.availableQuantity = this.quantity - (this.assignedQuantity || 0);
  
  // Update status based on quantity
  if (this.status !== 'maintenance' && this.status !== 'calibration' && this.status !== 'retired') {
    if (this.availableQuantity === 0) {
      this.status = 'out-of-stock';
    } else if (this.assignedQuantity > 0 && this.availableQuantity > 0) {
      this.status = 'assigned';
    } else {
      this.status = 'available';
    }
  }
  
  // Calculate total value
  if (this.unitPrice && this.quantity) {
    this.totalValue = this.unitPrice * this.quantity;
  }
  
  next();
});

// Virtual for calibration status
roboticsInventorySchema.virtual('calibrationDue').get(function () {
  if (!this.requiresCalibration || !this.nextCalibrationDate) return false;
  return new Date() >= this.nextCalibrationDate;
});

module.exports = mongoose.model('RoboticsInventory', roboticsInventorySchema);
