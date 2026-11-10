require('dotenv').config();
const mongoose = require('mongoose');
const readline = require('readline');

/**
 * ⚠️ EXTREME DANGER: DROP ALL COLLECTIONS FROM DATABASE ⚠️
 * This script will permanently DELETE ALL COLLECTIONS (structure + data)
 * This is more destructive than deleteAllData.js
 * This action CANNOT be undone!
 */

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

async function dropAllCollections() {
  try {
    console.log('\n╔════════════════════════════════════════════════════════╗');
    console.log('║  ⚠️  EXTREME WARNING: DROP ALL COLLECTIONS  ⚠️        ║');
    console.log('╚════════════════════════════════════════════════════════╝\n');
    
    console.log('📋 This script will COMPLETELY DROP ALL COLLECTIONS from:');
    console.log(`   Database: ${process.env.MONGO_URI}\n`);
    
    console.log('⚠️  This will DELETE:');
    console.log('   - ALL DATA (every document)');
    console.log('   - ALL COLLECTIONS (structure)');
    console.log('   - ALL INDEXES');
    console.log('   - EVERYTHING in the database\n');
    
    console.log('🚨 THIS IS MORE DESTRUCTIVE THAN deleteAllData.js!');
    console.log('🚨 THIS ACTION CANNOT BE UNDONE!\n');
    
    // Ask for confirmation
    rl.question('Type "DROP EVERYTHING" to confirm (case-sensitive): ', async (answer) => {
      if (answer !== 'DROP EVERYTHING') {
        console.log('\n❌ Operation cancelled. Database not modified.');
        rl.close();
        process.exit(0);
      }
      
      console.log('\n🔌 Connecting to MongoDB...');
      await mongoose.connect(process.env.MONGO_URI);
      console.log('✓ Connected to MongoDB\n');
      
      const db = mongoose.connection.db;
      const collections = await db.listCollections().toArray();
      
      console.log(`📊 Found ${collections.length} collections\n`);
      console.log('🗑️  Dropping all collections...\n');
      
      let droppedCount = 0;
      
      for (const collection of collections) {
        const collectionName = collection.name;
        try {
          await db.collection(collectionName).drop();
          console.log(`   ✓ ${collectionName}: Dropped`);
          droppedCount++;
        } catch (error) {
          console.log(`   ✗ ${collectionName}: Failed (${error.message})`);
        }
      }
      
      console.log('\n╔════════════════════════════════════════════════════════╗');
      console.log('║              ALL COLLECTIONS DROPPED                   ║');
      console.log('╚════════════════════════════════════════════════════════╝\n');
      console.log(`📊 Summary:`);
      console.log(`   Collections dropped: ${droppedCount}/${collections.length}`);
      console.log(`\n✓ All collections have been permanently deleted.`);
      console.log(`\n💡 The database is now completely empty.`);
      console.log(`   Collections will be recreated when you run the app.\n`);
      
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

dropAllCollections();
