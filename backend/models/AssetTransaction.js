const mongoose = require('mongoose');
const { TRANSACTION_ACTIONS } = require('../utils/workstationConstants');

const assetTransactionSchema = new mongoose.Schema(
  {
    action: {
      type: String,
      enum: TRANSACTION_ACTIONS,
      required: true,
    },
    workstation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ITSystem',
    },
    workstationId: String,
    asset: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Asset',
    },
    inventoryItem: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'InventoryItem',
    },
    allocation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Allocation',
    },
    componentId: String,
    previousValue: mongoose.Schema.Types.Mixed,
    newValue: mongoose.Schema.Types.Mixed,
    reason: {
      type: String,
      maxlength: 500,
    },
    notes: {
      type: String,
      maxlength: 1000,
    },
    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

assetTransactionSchema.index({ workstation: 1, createdAt: -1 });
assetTransactionSchema.index({ asset: 1, createdAt: -1 });
assetTransactionSchema.index({ allocation: 1, createdAt: -1 });
assetTransactionSchema.index({ action: 1, createdAt: -1 });

assetTransactionSchema.pre(['findOneAndUpdate', 'updateOne', 'updateMany'], function (next) {
  next(new Error('Asset transactions are append-only and cannot be updated'));
});

assetTransactionSchema.pre('deleteOne', { document: true, query: false }, function (next) {
  next(new Error('Asset transactions are append-only and cannot be deleted'));
});

module.exports = mongoose.model('AssetTransaction', assetTransactionSchema);
