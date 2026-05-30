require('dotenv').config();
const mongoose = require('mongoose');
const ITSystem = require('../models/ITSystem');
const SystemAllocationHistory = require('../models/SystemAllocationHistory');

async function runMigration() {
  await mongoose.connect(process.env.MONGO_URI);
  let created = 0;
  let skipped = 0;

  const systems = await ITSystem.find({ assignedTo: { $ne: null } }).select('_id assignedTo createdBy assignmentStartDate');
  for (const system of systems) {
    const existingCurrent = await SystemAllocationHistory.findOne({
      system: system._id,
      isCurrentAssignment: true,
    });
    if (existingCurrent) {
      skipped += 1;
      continue;
    }

    await SystemAllocationHistory.create({
      system: system._id,
      assignedToUser: system.assignedTo,
      assignedByUser: system.createdBy || null,
      startDate: system.assignmentStartDate || system.createdAt || new Date(),
      endDate: null,
      assignmentReason: 'Backfilled from existing current assignment',
      notes: '',
      isManualEntry: false,
      isCurrentAssignment: true,
      importedSource: 'migration_backfill',
    });
    created += 1;
  }

  console.log(`Manual allocation history migration done. Created: ${created}, skipped: ${skipped}`);
  await mongoose.connection.close();
}

runMigration().catch((err) => {
  console.error('Migration failed:', err);
  mongoose.connection.close().finally(() => process.exit(1));
});
