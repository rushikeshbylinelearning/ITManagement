const mongoose = require('mongoose');

const UserSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: {
    type: String,
    required: false,
    unique: true,
    sparse: true,
    trim: true,
    default: undefined,
  },
  password: { type: String },
  employeeId: {
    type: String,
    required: false,
    unique: true,
    sparse: true,
    trim: true,
    default: undefined,
  },
  seatNumber: { type: String },
  role: {
    type: String,
    enum: ['admin', 'user', 'intern', 'employee', 'technician'],
    default: 'user'
  },
  domain: {
    type: String,
    trim: true,
    default: null 
  }
}, { timestamps: true });


module.exports = mongoose.model('User', UserSchema);