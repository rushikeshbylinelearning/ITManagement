const mongoose = require('mongoose');

const systemAuditEventSchema = new mongoose.Schema(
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
    eventType: {
      type: String,
      required: true,
      enum: [
        'created',
        'updated',
        'deleted',
        'assigned',
        'unassigned',
        'status-changed',
        'component-added',
        'component-removed',
        'maintenance-scheduled',
        'maintenance-completed',
        'qr-generated',
        'specifications-updated',
        'notes-updated',
      ],
    },
    // Change tracking
    changes: {
      type: Map,
      of: mongoose.Schema.Types.Mixed,
    },
    previousValues: {
      type: Map,
      of: mongoose.Schema.Types.Mixed,
    },
    newValues: {
      type: Map,
      of: mongoose.Schema.Types.Mixed,
    },
    // Context
    description: {
      type: String,
      maxlength: 1000,
    },
    ipAddress: {
      type: String,
    },
    userAgent: {
      type: String,
    },
    // User
    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    performedByName: {
      type: String, // Cached for historical records
    },
  },
  {
    timestamps: true,
  }
);

// Indexes
systemAuditEventSchema.index({ system: 1, createdAt: -1 });
systemAuditEventSchema.index({ systemId: 1, eventType: 1 });
systemAuditEventSchema.index({ performedBy: 1, createdAt: -1 });
systemAuditEventSchema.index({ eventType: 1, createdAt: -1 });

module.exports = mongoose.model('SystemAuditEvent', systemAuditEventSchema);
