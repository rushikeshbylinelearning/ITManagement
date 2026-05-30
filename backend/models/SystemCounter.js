const mongoose = require('mongoose');

const SystemCounterSchema = new mongoose.Schema({
  _id: { type: String, default: 'systemId' },
  seq: { type: Number, default: 0 },
});

module.exports = mongoose.model('SystemCounter', SystemCounterSchema);
