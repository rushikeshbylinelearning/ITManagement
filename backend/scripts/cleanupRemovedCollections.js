/**
 * Cleanup Script for Removed Collections
 * 
 * This script drops MongoDB collections for removed features:
 * - tickets
 * - inquiries
 * - ticketcounters
 * 
 * CRITICAL: DO NOT drop the 'itsystems' collection - it is used by workstations.
 * 
 * Usage:
 *   node backend/scripts/cleanupRemovedCollections.js
 * 
 * Run this script only after confirming the application works without
 * the removed features.
 */

require('dotenv').config();
const mongoose = require('mongoose');

const collectionsToRemove = ['tickets', 'inquiries', 'ticketcounters'];

async function cleanupCollections() {
  try {
    // Connect to MongoDB
    await mongoose.connect(process.env.MONGO_URI);
    console.log('Connected to MongoDB');

    const db = mongoose.connection.db;
    const collections = await db.listCollections().toArray();
    const collectionNames = collections.map((c) => c.name);

    console.log('\nCollections found:', collectionNames.join(', '));
    console.log('\nCollections to remove:', collectionsToRemove.join(', '));
    console.log('\n⚠️  WARNING: This will permanently delete data from these collections!');
    console.log('⚠️  CRITICAL: The "itsystems" collection will NOT be dropped (used by workstations).\n');

    // Drop each collection
    for (const collectionName of collectionsToRemove) {
      if (collectionNames.includes(collectionName)) {
        await db.collection(collectionName).drop();
        console.log(`✓ Dropped collection: ${collectionName}`);
      } else {
        console.log(`ℹ Collection not found (already removed): ${collectionName}`);
      }
    }

    console.log('\n✓ Cleanup completed successfully');
  } catch (error) {
    console.error('\n✗ Error during cleanup:', error.message);
    process.exit(1);
  } finally {
    await mongoose.connection.close();
    console.log('\nMongoDB connection closed');
  }
}

// Run cleanup
cleanupCollections();
