require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');

/**
 * Seed Multiple Users Script
 * Creates admin, manager, and regular users for testing
 */

async function seedMultipleUsers() {
  try {
    console.log('\n╔════════════════════════════════════════════════════════╗');
    console.log('║           SEED MULTIPLE USERS                          ║');
    console.log('╚════════════════════════════════════════════════════════╝\n');
    
    console.log('🔌 Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGO_URI);
    console.log('✓ Connected to MongoDB\n');
    
    // Users to seed
    const users = [
      {
        name: 'System Administrator',
        email: 'admin@bylinelms.com',
        password: 'Admin@123456',
        role: 'admin',
        department: 'IT',
        employeeId: 'ADMIN001',
        referenceCode: 'ADM001',
        isActive: true,
        isVerified: true,
        shift: 'flexible',
      },
      {
        name: 'IT Manager',
        email: 'manager@bylinelms.com',
        password: 'Manager@123456',
        role: 'manager',
        department: 'IT',
        employeeId: 'MGR001',
        referenceCode: 'MGR001',
        isActive: true,
        isVerified: true,
        shift: 'flexible',
      },
      {
        name: 'IT Technician',
        email: 'technician@bylinelms.com',
        password: 'Tech@123456',
        role: 'technician',
        department: 'IT',
        employeeId: 'TECH001',
        referenceCode: 'TECH001',
        isActive: true,
        isVerified: true,
        shift: 'morning',
      },
      {
        name: 'Regular User',
        email: 'user@bylinelms.com',
        password: 'User@123456',
        role: 'user',
        department: 'Operations',
        employeeId: 'USER001',
        referenceCode: 'USR001',
        isActive: true,
        isVerified: true,
        shift: 'afternoon',
      },
    ];
    
    console.log(`👥 Creating ${users.length} users...\n`);
    
    let createdCount = 0;
    let skippedCount = 0;
    const createdUsers = [];
    
    for (const userData of users) {
      try {
        // Check if user already exists
        const existing = await User.findOne({ email: userData.email });
        
        if (existing) {
          console.log(`⚠️  Skipped: ${userData.name} (${userData.email}) - Already exists`);
          skippedCount++;
          continue;
        }
        
        // Create user
        const user = await User.create(userData);
        console.log(`✓ Created: ${user.name} (${user.email}) - ${user.role}`);
        createdCount++;
        createdUsers.push({
          name: user.name,
          email: user.email,
          password: userData.password,
          role: user.role,
        });
        
      } catch (error) {
        console.log(`✗ Failed: ${userData.name} (${userData.email}) - ${error.message}`);
      }
    }
    
    console.log('\n╔════════════════════════════════════════════════════════╗');
    console.log('║         USER SEEDING COMPLETE                          ║');
    console.log('╚════════════════════════════════════════════════════════╝\n');
    
    console.log(`📊 Summary:`);
    console.log(`   Created: ${createdCount}/${users.length}`);
    console.log(`   Skipped: ${skippedCount}/${users.length}\n`);
    
    if (createdUsers.length > 0) {
      console.log('🔑 Login Credentials:\n');
      createdUsers.forEach((user, index) => {
        console.log(`${index + 1}. ${user.name} (${user.role.toUpperCase()})`);
        console.log(`   Email: ${user.email}`);
        console.log(`   Password: ${user.password}\n`);
      });
      
      console.log('⚠️  SECURITY REMINDER:');
      console.log('   - Change all passwords after first login');
      console.log('   - Use strong passwords for production');
      console.log('   - Do not share credentials\n');
    }
    
    console.log('🚀 You can now log in to the application!\n');
    
    await mongoose.connection.close();
    console.log('✓ Database connection closed\n');
    
    process.exit(0);
    
  } catch (error) {
    console.error('\n❌ Error seeding users:', error.message);
    console.error(error);
    process.exit(1);
  }
}

seedMultipleUsers();
