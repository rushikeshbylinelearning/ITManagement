const mongoose = require('mongoose');

const inventoryItemSchema = new mongoose.Schema(
  {
    // Tracking mode discriminator
    trackingMode: {
      type: String,
      enum: ['bulk', 'individual'],
      default: 'bulk',
    },
    // Individual asset fields
    bylineDeviceId: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
      uppercase: true,
    },
    srNo: {
      type: Number,
      min: 1,
    },
    deviceType: {
      type: String,
      trim: true,
    },
    assetStatus: {
      type: String,
      enum: ['Available', 'Allocated', 'Under Repair', 'Damaged', 'Retired'],
    },
    location: {
      type: String,
      trim: true,
    },
    purchaseDate: {
      type: Date,
    },
    warrantyCost: {
      type: Number,
      min: 0,
    },
    isRetired: {
      type: Boolean,
      default: false,
    },
    retiredDate: {
      type: Date,
    },
    retiredReason: {
      type: String,
      maxlength: 500,
    },
    qrCode: {
      type: String,
    },
    qrCodeData: {
      type: String,
    },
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
      trim: true,
    },
    subcategory: {
      type: String,
      trim: true,
    },
    componentType: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ComponentType',
    },
    description: {
      type: String,
      maxlength: 1000,
    },
    // Quantity & Stock
    quantity: {
      type: Number,
      min: 0,
      default: 0,
    },
    minStockLevel: {
      type: Number,
      min: 0,
      default: 5,
    },
    maxStockLevel: {
      type: Number,
      min: 0,
    },
    unit: {
      type: String,
      enum: ['piece', 'box', 'kg', 'meter', 'liter', 'set', 'pack'],
      default: 'piece',
    },
    // Pricing
    unitPrice: {
      type: Number,
      min: 0,
    },
    totalValue: {
      type: Number,
      min: 0,
    },
    // Location
    warehouse: {
      type: String,
      trim: true,
    },
    shelf: {
      type: String,
      trim: true,
    },
    bin: {
      type: String,
      trim: true,
    },
    // Supplier
    supplier: {
      type: String,
      trim: true,
    },
    supplierContact: {
      type: String,
      trim: true,
    },
    // Status
    status: {
      type: String,
      enum: ['in-stock', 'low-stock', 'out-of-stock', 'discontinued'],
      default: 'in-stock',
    },
    // Specifications
    brand: {
      type: String,
      trim: true,
    },
    model: {
      type: String,
      trim: true,
    },
    deviceId: {
      type: String,
      trim: true,
    },
    serialNumber: {
      type: String,
      trim: true,
      // Not unique: Excel/real inventory can share or repeat serials.
      // Lookup uses a sparse non-unique index below.
    },
    invoiceNumber: {
      type: String,
      trim: true,
    },
    invoiceDate: {
      type: Date,
    },
    billImage: {
      fileId: {
        type: mongoose.Schema.Types.ObjectId,
      },
      filename: {
        type: String,
        trim: true,
      },
      contentType: {
        type: String,
        trim: true,
      },
      size: {
        type: Number,
      },
      uploadedAt: {
        type: Date,
      },
    },
    warrantyYears: {
      type: Number,
      min: 0,
    },
    warrantyExpiry: {
      type: Date,
    },
    warrantyRegistered: {
      type: Boolean,
      default: false,
    },
    specifications: {
      type: Map,
      of: String,
    },
    // Tracking
    lastRestockDate: {
      type: Date,
    },
    lastRestockQuantity: {
      type: Number,
    },
    lastOrderDate: {
      type: Date,
    },
    // Metadata
    notes: {
      type: String,
      maxlength: 1000,
    },
    tags: [String],
    importSource: {
      type: String,
      trim: true,
    },
    sourceRow: {
      type: Number,
      min: 1,
    },
    isActive: {
      type: Boolean,
      default: true,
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
inventoryItemSchema.index({ itemCode: 1 });
inventoryItemSchema.index({ category: 1, subcategory: 1 });
inventoryItemSchema.index({ status: 1 });
inventoryItemSchema.index({ componentType: 1 });
inventoryItemSchema.index({ importSource: 1, sourceRow: 1 });
inventoryItemSchema.index({ bylineDeviceId: 1, isRetired: 1 });
inventoryItemSchema.index({ trackingMode: 1, deviceType: 1 });
inventoryItemSchema.index({ assetStatus: 1 });
inventoryItemSchema.index(
  { serialNumber: 1 },
  { sparse: true, name: 'serialNumber_sparse_1' }
);

/**
 * Drop legacy unique serialNumber index that breaks allocation/inventory updates
 * when the same serial appears on more than one item.
 */
inventoryItemSchema.statics.ensureSerialNumberIndex = async function ensureSerialNumberIndex() {
  try {
    const indexes = await this.collection.indexes();
    const legacyUnique = indexes.find(
      (index) =>
        index.name === 'serialNumber_1' &&
        index.unique === true &&
        index.key &&
        index.key.serialNumber === 1
    );
    if (legacyUnique) {
      await this.collection.dropIndex('serialNumber_1');
      console.log('Dropped legacy unique inventory serialNumber_1 index');
    }
    await this.syncIndexes();
  } catch (error) {
    console.warn('Could not reconcile inventory serialNumber index:', error.message);
  }
};

// Auto-update status based on quantity (for bulk items)
inventoryItemSchema.pre('save', function (next) {
  // Only apply auto-status logic to bulk inventory
  if (this.trackingMode === 'bulk') {
    if (this.quantity === 0) {
      this.status = 'out-of-stock';
    } else if (this.quantity <= this.minStockLevel) {
      this.status = 'low-stock';
    } else {
      this.status = 'in-stock';
    }
  }
  
  // Calculate total value
  if (this.unitPrice && this.quantity) {
    this.totalValue = this.unitPrice * this.quantity;
  }
  
  next();
});

// Virtual for location string
inventoryItemSchema.virtual('locationString').get(function () {
  const parts = [this.warehouse, this.shelf, this.bin].filter(Boolean);
  return parts.join(' / ');
});

module.exports = mongoose.model('InventoryItem', inventoryItemSchema);
