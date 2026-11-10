const mongoose = require('mongoose');

const systemAllocationHistorySchema = new mongoose.Schema(
  {
    system: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ITSystem',
      required: true,
    },
    systemId: {
      type: String,
      required: true,
    },
    action: {
      type: String,
      enum: [
        'assigned',
        'unassigned',
        'transferred',
        'status-changed',
        'component-added',
        'component-removed',
        'partial-return',
        'replacement',
        'acknowledged',
      ],
      required: true,
    },
    // User assignment tracking
    fromUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    toUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    // Status changes
    fromStatus: {
      type: String,
    },
    toStatus: {
      type: String,
    },
    // Component changes
    component: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Asset',
    },
    componentType: {
      type: String,
    },
    // Metadata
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

// Indexes
systemAllocationHistorySchema.index({ system: 1, createdAt: -1 });
systemAllocationHistorySchema.index({ systemId: 1 });
systemAllocationHistorySchema.index({ toUser: 1, createdAt: -1 });
systemAllocationHistorySchema.index({ fromUser: 1, createdAt: -1 });

module.exports = mongoose.model('SystemAllocationHistory', systemAllocationHistorySchema);
