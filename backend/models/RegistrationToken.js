const mongoose = require('mongoose');

const registrationTokenSchema = new mongoose.Schema({
  token: {
    type: String,
    required: true,
    unique: true,
    index: true
  },
  user_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  expires_at: {
    type: Date,
    required: true,
    index: { expireAfterSeconds: 0 } // TTL index for automatic cleanup
  },
  used: {
    type: Boolean,
    default: false
  },
  used_at: {
    type: Date
  },
  host_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Host'
  },
  created_by: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  metadata: {
    ip_address: String,
    user_agent: String,
    download_count: {
      type: Number,
      default: 0
    }
  }
}, {
  timestamps: true
});

// Ensure token expires after the specified time
registrationTokenSchema.index({ expires_at: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('RegistrationToken', registrationTokenSchema);