const mongoose = require('mongoose');

const SystemAllocationHistorySchema = new mongoose.Schema(
  {
    system: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ITSystem',
      required: true,
      index: true,
    },
    assignedToUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    assignedByUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    startDate: {
      type: Date,
      required: true,
      index: true,
    },
    endDate: {
      type: Date,
      default: null,
    },
    assignmentReason: {
      type: String,
      trim: true,
      default: '',
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
    department: {
      type: String,
      trim: true,
      default: '',
    },
    role: {
      type: String,
      trim: true,
      default: '',
    },
    isManualEntry: {
      type: Boolean,
      default: true,
      index: true,
    },
    isCurrentAssignment: {
      type: Boolean,
      default: false,
      index: true,
    },
    importedSource: {
      type: String,
      trim: true,
      default: null,
    },
  },
  { timestamps: true }
);

SystemAllocationHistorySchema.index({ system: 1, isCurrentAssignment: 1 });
SystemAllocationHistorySchema.index({ system: 1, startDate: 1, createdAt: 1 });

module.exports = mongoose.model('SystemAllocationHistory', SystemAllocationHistorySchema);
