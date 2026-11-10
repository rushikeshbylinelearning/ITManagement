const path = require('path');
const mongoose = require('mongoose');

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const ITSystem = require('../models/ITSystem');
const Allocation = require('../models/Allocation');
const Asset = require('../models/Asset');
const SoftwareInstallation = require('../models/SoftwareInstallation');
const AssetTransaction = require('../models/AssetTransaction');
const workstationIdService = require('../services/workstationIdService');

/**
 * Backward-compatible workstation kit migration.
 *
 * - Does not rename systemId, assetId, or employee codes
 * - Adds workstationId (BYL-WS-NNN) where missing
 * - Ensures indexes for new fields and collections
 * - Idempotent: safe to re-run
 *
 * Rollback: node scripts/rollbackWorkstationKits.js
 */
async function run() {
  if (!process.env.MONGO_URI) {
    throw new Error('MONGO_URI is required');
  }

  await mongoose.connect(process.env.MONGO_URI);
  console.log('Connected. Backfilling workstation IDs...');

  const systems = await ITSystem.find({
    $or: [{ workstationId: { $exists: false } }, { workstationId: null }, { workstationId: '' }],
  }).select('_id systemId workstationId');

  let assigned = 0;
  for (const system of systems) {
    system.workstationId = await workstationIdService.generateWorkstationId();
    await system.save();
    assigned += 1;
  }
  console.log(`Assigned workstationId to ${assigned} system(s).`);

  await Promise.all([
    ITSystem.createIndexes(),
    Allocation.createIndexes(),
    Asset.createIndexes(),
    SoftwareInstallation.createIndexes(),
    AssetTransaction.createIndexes(),
  ]);
  console.log('Indexes are current for kits, allocations, assets, software, and transactions.');
}

run()
  .then(() => {
    console.log('Workstation kit migration completed.');
  })
  .catch((error) => {
    console.error('Workstation kit migration failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.connection.close();
  });
