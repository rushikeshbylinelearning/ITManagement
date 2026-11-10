const mongoose = require('mongoose');

// Counter for auto-generating system IDs
const systemCounterSchema = new mongoose.Schema({
  _id: {
    type: String,
    required: true,
  },
  sequence: {
    type: Number,
    default: 0,
  },
});

module.exports = mongoose.model('SystemCounter', systemCounterSchema);
