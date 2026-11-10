require('dotenv').config();
const mongoose = require('mongoose');
const readline = require('readline');

/**
 * ⚠️ DELETE IT INVENTORY DATA ⚠️
 * This script will permanently delete IT inventory-related data:
 * - Assets
 * - IT Systems (Workstations)
 * - Allocations
 * - Inventory Items
 * - Component Types
 * - Software Installations
 * - Asset Transactions
 * - System Allocation Histories
 * - System Audit Events
 * - System Counters
 * 
 * This action CANNOT be undone!
 * 
 * PRESERVED:
 * - Users
 * - HR Inventory
 * - Robotics Inventory
 * - Announcements
 * - SSO Audit Events
 * - Attendance Logs
 * - Registration Tokens
 */

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

async function deleteITInventory() {
  try {
    console.log('\n╔════════════════════════════════════════════════════════╗');
    console.log('║    ⚠️  WARNING: DELETE IT INVENTORY DATA  ⚠️          ║');
    console.log('╚════════════════════════════════════════════════════════╝\n');
    
    console.log('📋 This script will DELETE the following collections:');
    console.log('   ✗ assets');
    console.log('   ✗ itsystems (workstations)');
    console.log('   ✗ allocations');
    console.log('   ✗ inventoryitems');
    console.log('   ✗ componenttypes');
    console.log('   ✗ softwareinstallations');
    console.log('   ✗ assettransactions');
    console.log('   ✗ systemallocationhistories');
    console.log('   ✗ systemauditevents');
    console.log('   ✗ systemcounters\n');
    
    console.log('📋 The following will be PRESERVED:');
    console.log('   ✓ users');
    console.log('   ✓ hrinventoryitems');
    console.log('   ✓ roboticsinventories');
    console.log('   ✓ announcements');
    console.log('   ✓ attendancelogs');
    console.log('   ✓ registrationtokens');
    console.log('   ✓ ssoauditevents\n');
    
    console.log('🚨 THIS ACTION CANNOT BE UNDONE!\n');
    
    // Ask for confirmation
    rl.question('Type "DELETE IT INVENTORY" to confirm (case-sensitive): ', async (answer) => {
      if (answer !== 'DELETE IT INVENTORY') {
        console.log('\n❌ Deletion cancelled. Database not modified.');
        rl.close();
        process.exit(0);
      }
      
      console.log('\n🔌 Connecting to MongoDB...');
      await mongoose.connect(process.env.MONGO_URI);
      console.log('✓ Connected to MongoDB\n');
      
      const db = mongoose.connection.db;
      
      // Collections to delete (IT Inventory related only)
      const collectionsToDelete = [
        'assets',
        'itsystems',
        'allocations',
        'inventoryitems',
        'componenttypes',
        'softwareinstallations',
        'assettransactions',
        'systemallocationhistories',
        'systemauditevents',
        'systemcounters'
      ];
      
      console.log('🗑️  Deleting IT inventory data...\n');
      
      let deletedCount = 0;
      let totalDocuments = 0;
      
      for (const collectionName of collectionsToDelete) {
        try {
          const collection = db.collection(collectionName);
          const count = await collection.countDocuments();
          
          if (count === 0) {
            console.log(`   ⊘ ${collectionName}: Already empty (0 documents)`);
            continue;
          }
          
          const result = await collection.deleteMany({});
          console.log(`   ✓ ${collectionName}: ${result.deletedCount} documents deleted`);
          deletedCount++;
          totalDocuments += result.deletedCount;
        } catch (error) {
          console.log(`   ✗ ${collectionName}: Failed (${error.message})`);
        }
      }
      
      console.log('\n╔════════════════════════════════════════════════════════╗');
      console.log('║         IT INVENTORY DELETION COMPLETE                 ║');
      console.log('╚════════════════════════════════════════════════════════╝\n');
      console.log(`📊 Summary:`);
      console.log(`   Collections cleared: ${deletedCount}`);
      console.log(`   Total documents deleted: ${totalDocuments}`);
      console.log(`\n✓ IT inventory data has been permanently deleted.`);
      console.log(`\n💡 Users, HR inventory, and other data preserved.`);
      console.log(`   You can now start fresh with empty IT inventory.\n`);
      
      await mongoose.connection.close();
      console.log('✓ Database connection closed\n');
      
      rl.close();
      process.exit(0);
    });
    
  } catch (error) {
    console.error('\n❌ Error:', error.message);
    console.error(error);
    rl.close();
    process.exit(1);
  }
}

// Handle Ctrl+C
rl.on('SIGINT', () => {
  console.log('\n\n❌ Operation cancelled by user.');
  rl.close();
  process.exit(0);
});

deleteITInventory();
