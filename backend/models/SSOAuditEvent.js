const mongoose = require('mongoose');

const ssoAuditEventSchema = new mongoose.Schema(
  {
    // SSO Event details
    eventType: {
      type: String,
      required: true,
      enum: [
        'sso-login-attempt',
        'sso-login-success',
        'sso-login-failure',
        'sso-token-validation',
        'sso-token-invalid',
        'sso-token-expired',
        'sso-auto-provision',
        'sso-session-created',
        'sso-logout',
      ],
    },
    // User information
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    ssoId: {
      type: String,
      trim: true,
    },
    email: {
      type: String,
      lowercase: true,
      trim: true,
    },
    userName: {
      type: String, // Cached for historical records
      trim: true,
    },
    // SSO Token details
    tokenPayload: {
      type: Map,
      of: mongoose.Schema.Types.Mixed,
    },
    issuer: {
      type: String,
    },
    audience: {
      type: String,
    },
    // Session information
    sessionId: {
      type: String,
    },
    // Request context
    ipAddress: {
      type: String,
    },
    userAgent: {
      type: String,
    },
    origin: {
      type: String, // Referrer domain
    },
    // Success/Failure details
    success: {
      type: Boolean,
      required: true,
    },
    errorMessage: {
      type: String,
      maxlength: 1000,
    },
    errorCode: {
      type: String,
    },
    // Auto-provisioning details
    wasAutoProvisioned: {
      type: Boolean,
      default: false,
    },
    provisionedData: {
      type: Map,
      of: String,
    },
    // Additional metadata
    notes: {
      type: String,
      maxlength: 1000,
    },
    metadata: {
      type: Map,
      of: mongoose.Schema.Types.Mixed,
    },
  },
  {
    timestamps: true,
  }
);

// Indexes
ssoAuditEventSchema.index({ user: 1, createdAt: -1 });
ssoAuditEventSchema.index({ ssoId: 1, createdAt: -1 });
ssoAuditEventSchema.index({ eventType: 1, createdAt: -1 });
ssoAuditEventSchema.index({ success: 1, eventType: 1, createdAt: -1 });
ssoAuditEventSchema.index({ ipAddress: 1, createdAt: -1 });

// Static method to log SSO event
ssoAuditEventSchema.statics.logEvent = async function (eventData) {
  try {
    const event = new this(eventData);
    await event.save();
    return event;
  } catch (error) {
    console.error('Failed to log SSO audit event:', error);
    // Don't throw - audit logging failure shouldn't break auth flow
    return null;
  }
};

module.exports = mongoose.model('SSOAuditEvent', ssoAuditEventSchema);
