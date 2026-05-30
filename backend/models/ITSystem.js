const mongoose = require('mongoose');

const STATUS_VALUES = ['Available', 'Assigned', 'Repair', 'Damaged', 'Retired', 'Scrapped'];
const ASSET_TYPES = ['Desktop', 'Laptop', 'Workstation'];

const ITSystemSchema = new mongoose.Schema(
  {
    systemId: {
      type: String,
      required: true,
      unique: true,
      immutable: true,
      trim: true,
    },
    assetType: {
      type: String,
      enum: ASSET_TYPES,
      default: 'Workstation',
    },
    status: {
      type: String,
      enum: STATUS_VALUES,
      default: 'Available',
      index: true,
    },
    primarySerialNumber: { type: String, trim: true, index: true },
    specifications: {
      cpuBox: String,
      processor: String,
      gpu: String,
      ram: String,
      storage: String,
    },
    peripherals: {
      monitorMake: String,
      monitorSerialNo: String,
      monitorMake2: String,
      monitorSerialNo2: String,
      keyboardMake: String,
      kbSerialNo: String,
      mouseMake: String,
      mouseSerialNo: String,
      upsMake: String,
      upsSerialNo: String,
      penTabMake: String,
      penTabSn: String,
      headphoneMake: String,
      headphoneSn: String,
      laptopMake: String,
      laptopSerialNo: String,
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    assignmentStartDate: { type: Date },
    department: { type: String, trim: true, index: true },
    location: { type: String, trim: true },
    seatNo: { type: String, trim: true },
    purchaseDate: { type: Date },
    warrantyExpiry: { type: Date },
    isWarrantyRegistered: { type: Boolean, default: false },
    remark: { type: String, trim: true },
    allocation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Allocation',
      default: null,
    },
    inventoryItem: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'InventoryItem',
      default: null,
      sparse: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    qrCode: {
      filePath: String,
      detailUrl: String,
      generatedAt: Date,
    },
  },
  { timestamps: true }
);

ITSystemSchema.index({ systemId: 'text', primarySerialNumber: 'text', 'specifications.cpuBox': 'text' });
ITSystemSchema.index({ status: 1, assetType: 1 });
ITSystemSchema.index({ warrantyExpiry: 1 });

module.exports = mongoose.model('ITSystem', ITSystemSchema);
module.exports.STATUS_VALUES = STATUS_VALUES;
module.exports.ASSET_TYPES = ASSET_TYPES;
