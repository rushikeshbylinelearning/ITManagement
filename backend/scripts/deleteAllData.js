require('dotenv').config();
const mongoose = require('mongoose');
const readline = require('readline');

/**
 * ⚠️ DANGER: DELETE ALL DATA FROM DATABASE ⚠️
 * This script will permanently delete ALL data from ALL collections
 * This action CANNOT be undone!
 */

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

async function deleteAllData() {
  try {
    console.log('\n╔════════════════════════════════════════════════════════╗');
    console.log('║  ⚠️  WARNING: DELETE ALL DATA FROM DATABASE  ⚠️       ║');
    console.log('╚════════════════════════════════════════════════════════╝\n');
    
    console.log('📋 This script will DELETE ALL DATA from:');
    console.log(`   Database: ${process.env.MONGO_URI}\n`);
    
    console.log('⚠️  ALL COLLECTIONS will be cleared:');
    console.log('   - users');
    console.log('   - assets');
    console.log('   - itsystems (including workstations)');
    console.log('   - allocations');
    console.log('   - inventoryitems');
    console.log('   - hrinventoryitems');
    console.log('   - roboticsinventories');
    console.log('   - softwareinstallations');
    console.log('   - assettransactions');
    console.log('   - systemallocationhistories');
    console.log('   - announcements');
    console.log('   - attendancelogs');
    console.log('   - registrationtokens');
    console.log('   - ssoauditevents');
    console.log('   - componenttypes');
    console.log('   - systemcounters');
    console.log('   - systemauditevents');
    console.log('   - AND ALL OTHER COLLECTIONS\n');
    
    console.log('🚨 THIS ACTION CANNOT BE UNDONE!\n');
    
    // Ask for confirmation
    rl.question('Type "DELETE ALL DATA" to confirm (case-sensitive): ', async (answer) => {
      if (answer !== 'DELETE ALL DATA') {
        console.log('\n❌ Deletion cancelled. Database not modified.');
        rl.close();
        process.exit(0);
      }
      
      console.log('\n🔌 Connecting to MongoDB...');
      await mongoose.connect(process.env.MONGO_URI);
      console.log('✓ Connected to MongoDB\n');
      
      const db = mongoose.connection.db;
      const collections = await db.listCollections().toArray();
      
      console.log(`📊 Found ${collections.length} collections\n`);
      console.log('🗑️  Deleting all data...\n');
      
      let deletedCount = 0;
      let totalDocuments = 0;
      
      for (const collection of collections) {
        const collectionName = collection.name;
        try {
          const count = await db.collection(collectionName).countDocuments();
          const result = await db.collection(collectionName).deleteMany({});
          
          console.log(`   ✓ ${collectionName}: ${result.deletedCount} documents deleted`);
          deletedCount++;
          totalDocuments += result.deletedCount;
        } catch (error) {
          console.log(`   ✗ ${collectionName}: Failed (${error.message})`);
        }
      }
      
      console.log('\n╔════════════════════════════════════════════════════════╗');
      console.log('║              DELETION COMPLETE                         ║');
      console.log('╚════════════════════════════════════════════════════════╝\n');
      console.log(`📊 Summary:`);
      console.log(`   Collections cleared: ${deletedCount}/${collections.length}`);
      console.log(`   Total documents deleted: ${totalDocuments}`);
      console.log(`\n✓ All data has been permanently deleted from the database.`);
      console.log(`\n💡 The database structure (collections) remains intact.`);
      console.log(`   You can now start fresh with empty collections.\n`);
      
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

deleteAllData();
