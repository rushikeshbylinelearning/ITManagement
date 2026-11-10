require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');

/**
 * Seed Admin User Script
 * Creates a default admin user for initial system access
 */

async function seedAdminUser() {
  try {
    console.log('\n╔════════════════════════════════════════════════════════╗');
    console.log('║           SEED ADMIN USER                              ║');
    console.log('╚════════════════════════════════════════════════════════╝\n');
    
    console.log('🔌 Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGO_URI);
    console.log('✓ Connected to MongoDB\n');
    
    // Admin user details
    const adminData = {
      name: 'System Administrator',
      email: 'admin@bylinelms.com',
      password: 'Admin@123456', // Change this password immediately after first login
      role: 'admin',
      department: 'IT',
      employeeId: 'ADMIN001',
      referenceCode: 'ADM001',
      isActive: true,
      isVerified: true,
      shift: 'flexible',
    };
    
    console.log('👤 Admin user details:');
    console.log(`   Name: ${adminData.name}`);
    console.log(`   Email: ${adminData.email}`);
    console.log(`   Password: ${adminData.password}`);
    console.log(`   Role: ${adminData.role}`);
    console.log(`   Employee ID: ${adminData.employeeId}`);
    console.log(`   Reference Code: ${adminData.referenceCode}`);
    console.log(`   Status: Active\n`);
    
    // Check if admin already exists
    const existingAdmin = await User.findOne({ email: adminData.email });
    
    if (existingAdmin) {
      console.log('⚠️  Admin user already exists!');
      console.log(`   Email: ${existingAdmin.email}`);
      console.log(`   Name: ${existingAdmin.name}`);
      console.log(`   Role: ${existingAdmin.role}`);
      console.log(`   Status: ${existingAdmin.isActive ? 'Active' : 'Inactive'}\n`);
      
      console.log('💡 If you need to reset the password, delete the user first:');
      console.log(`   db.users.deleteOne({ email: "${adminData.email}" })\n`);
      
      await mongoose.connection.close();
      process.exit(0);
    }
    
    // Create admin user
    console.log('🔧 Creating admin user...');
    const adminUser = await User.create(adminData);
    
    console.log('\n╔════════════════════════════════════════════════════════╗');
    console.log('║         ADMIN USER CREATED SUCCESSFULLY                ║');
    console.log('╚════════════════════════════════════════════════════════╝\n');
    
    console.log('✓ Admin user created:');
    console.log(`   ID: ${adminUser._id}`);
    console.log(`   Name: ${adminUser.name}`);
    console.log(`   Email: ${adminUser.email}`);
    console.log(`   Role: ${adminUser.role}`);
    console.log(`   Employee ID: ${adminUser.employeeId}\n`);
    
    console.log('🔑 Login credentials:');
    console.log(`   Email: ${adminData.email}`);
    console.log(`   Password: ${adminData.password}\n`);
    
    console.log('⚠️  IMPORTANT SECURITY NOTES:');
    console.log('   1. Change the admin password immediately after first login');
    console.log('   2. Do not share these credentials');
    console.log('   3. Use strong passwords for production\n');
    
    console.log('🚀 You can now log in to the application!\n');
    
    await mongoose.connection.close();
    console.log('✓ Database connection closed\n');
    
    process.exit(0);
    
  } catch (error) {
    console.error('\n❌ Error seeding admin user:', error.message);
    console.error(error);
    
    if (error.code === 11000) {
      console.log('\n💡 Duplicate key error - user already exists.');
      console.log('   Check the email, employeeId, or referenceCode.\n');
    }
    
    process.exit(1);
  }
}

seedAdminUser();
