const path = require('path');
const mongoose = require('mongoose');

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

/**
 * Rollback guidance for workstation kit fields.
 *
 * This does NOT delete IT systems, assets, users, or historical allocations.
 * It only removes kit-specific IDs/accessories added by migrateWorkstationKits.js
 * and drops the software/transaction collections if they exist.
 *
 * Existing systemId values and allocation records are preserved.
 */
async function run() {
  if (!process.env.MONGO_URI) {
    throw new Error('MONGO_URI is required');
  }

  await mongoose.connect(process.env.MONGO_URI);

  const systems = mongoose.connection.collection('itsystems');
  const result = await systems.updateMany(
    {},
    { $unset: { workstationId: 1, accessories: 1 } }
  );
  console.log(`Cleared workstation kit fields on ${result.modifiedCount} system document(s).`);

  try {
    await mongoose.connection.collection('softwareinstallations').drop();
    console.log('Dropped softwareinstallations collection.');
  } catch (error) {
    if (error.codeName !== 'NamespaceNotFound') throw error;
    console.log('softwareinstallations collection not present.');
  }

  try {
    await mongoose.connection.collection('assettransactions').drop();
    console.log('Dropped assettransactions collection.');
  } catch (error) {
    if (error.codeName !== 'NamespaceNotFound') throw error;
    console.log('assettransactions collection not present.');
  }

  console.log('Rollback complete. Historical allocations and system IDs were not deleted.');
}

run()
  .catch((error) => {
    console.error('Workstation kit rollback failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.connection.close();
  });
