const mongoose = require('mongoose');

const EVENT_TYPES = [
  'system_created',
  'assigned',
  'unassigned',
  'reassigned',
  'hardware_change',
  'status_change',
  'location_change',
  'department_change',
  'warranty_update',
  'specification_update',
  'qr_regenerated',
  'note',
];

const SystemAuditEventSchema = new mongoose.Schema(
  {
    system: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ITSystem',
      required: true,
      index: true,
    },
    systemIdLabel: { type: String, required: true, index: true },
    eventType: {
      type: String,
      required: true,
      enum: EVENT_TYPES,
      index: true,
    },
    title: { type: String, required: true },
    description: { type: String, default: '' },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    performedByName: { type: String },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

SystemAuditEventSchema.index({ system: 1, createdAt: -1 });

SystemAuditEventSchema.pre(['updateOne', 'updateMany', 'findOneAndUpdate', 'deleteOne', 'deleteMany'], function blockMutations(next) {
  next(new Error('Audit events are immutable and cannot be modified or deleted.'));
});

module.exports = mongoose.model('SystemAuditEvent', SystemAuditEventSchema);
module.exports.EVENT_TYPES = EVENT_TYPES;
