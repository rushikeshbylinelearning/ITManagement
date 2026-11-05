require('dotenv').config();
const mongoose = require('mongoose');
const DeviceType = require('../models/DeviceType');

/**
 * Seed Device Types Script
 * Creates default device types for IT asset management
 */

const deviceTypesData = [
  { name: 'Monitor', description: 'Display monitors and screens', icon: '🖥️', sortOrder: 1, isActive: true },
  { name: 'Keyboard', description: 'Computer keyboards', icon: '⌨️', sortOrder: 2, isActive: true },
  { name: 'Mouse', description: 'Computer mice and pointing devices', icon: '🖱️', sortOrder: 3, isActive: true },
  { name: 'Laptop', description: 'Portable laptop computers', icon: '💻', sortOrder: 4, isActive: true },
  { name: 'Desktop PC', description: 'Desktop computers and workstations', icon: '🖥️', sortOrder: 5, isActive: true },
  { name: 'Printer', description: 'Printers and printing devices', icon: '🖨️', sortOrder: 6, isActive: true },
  { name: 'Scanner', description: 'Document scanners', icon: '📠', sortOrder: 7, isActive: true },
  { name: 'Network Equipment', description: 'Routers, switches, and network devices', icon: '🌐', sortOrder: 8, isActive: true },
  { name: 'Server', description: 'Server hardware', icon: '🗄️', sortOrder: 9, isActive: true },
  { name: 'Tablet', description: 'Tablet devices', icon: '📱', sortOrder: 10, isActive: true },
  { name: 'Mobile Phone', description: 'Mobile phones and smartphones', icon: '📱', sortOrder: 11, isActive: true },
  { name: 'Webcam', description: 'Web cameras', icon: '📷', sortOrder: 12, isActive: true },
  { name: 'Headset', description: 'Headsets and audio devices', icon: '🎧', sortOrder: 13, isActive: true },
  { name: 'Docking Station', description: 'Laptop docking stations', icon: '🔌', sortOrder: 14, isActive: true },
  { name: 'UPS', description: 'Uninterruptible Power Supply', icon: '🔋', sortOrder: 15, isActive: true },
];

async function seedDeviceTypes() {
  try {
    console.log('\n╔════════════════════════════════════════════════════════╗');
    console.log('║           SEED DEVICE TYPES                            ║');
    console.log('╚════════════════════════════════════════════════════════╝\n');
    
    console.log('🔌 Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGO_URI);
    console.log('✓ Connected to MongoDB\n');
    
    console.log('📋 Device types to seed:');
    deviceTypesData.forEach((type, index) => {
      console.log(`   ${index + 1}. ${type.icon} ${type.name} (sortOrder: ${type.sortOrder})`);
    });
    console.log();
    
    // Check existing device types
    const existingCount = await DeviceType.countDocuments();
    
    if (existingCount > 0) {
      console.log(`⚠️  Found ${existingCount} existing device type(s) in database`);
      console.log('   Checking for duplicates...\n');
      
      let skipped = 0;
      let created = 0;
      
      for (const typeData of deviceTypesData) {
        const existing = await DeviceType.findOne({ name: typeData.name });
        
        if (existing) {
          console.log(`   ⏭️  Skipped: ${typeData.icon} ${typeData.name} (already exists)`);
          skipped++;
        } else {
          await DeviceType.create(typeData);
          console.log(`   ✓ Created: ${typeData.icon} ${typeData.name}`);
          created++;
        }
      }
      
      console.log(`\n📊 Summary:`);
      console.log(`   Created: ${created}`);
      console.log(`   Skipped: ${skipped}`);
      console.log(`   Total in DB: ${existingCount + created}\n`);
      
    } else {
      console.log('🔧 Creating device types...');
      const createdTypes = await DeviceType.insertMany(deviceTypesData);
      
      console.log('\n╔════════════════════════════════════════════════════════╗');
      console.log('║      DEVICE TYPES CREATED SUCCESSFULLY                 ║');
      console.log('╚════════════════════════════════════════════════════════╝\n');
      
      console.log(`✓ Created ${createdTypes.length} device types:\n`);
      
      createdTypes.forEach(type => {
        console.log(`   ${type.icon} ${type.name} (ID: ${type._id})`);
      });
      console.log();
    }
    
    console.log('🚀 Device types are ready for use!\n');
    
    await mongoose.connection.close();
    console.log('✓ Database connection closed\n');
    
    process.exit(0);
    
  } catch (error) {
    console.error('\n❌ Error seeding device types:', error.message);
    console.error(error);
    
    if (error.code === 11000) {
      console.log('\n💡 Duplicate key error - device type name already exists.\n');
    }
    
    process.exit(1);
  }
}

seedDeviceTypes();
