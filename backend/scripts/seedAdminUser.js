try {
  require('dotenv').config();
} catch (e) {
  // dotenv is optional if env vars are already provided by host/PM2
}
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const User = require('../models/User');

async function seedAdmin() {
  const mongoUri = process.env.MONGO_URI;
  if (!mongoUri) {
    throw new Error('MONGO_URI is missing in environment.');
  }

  const adminEmail = (process.env.ADMIN_EMAIL || 'superadmin@bylinelms.com').trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || 'Admin@12345';
  const adminName = (process.env.ADMIN_NAME || 'Super Admin').trim();

  await mongoose.connect(mongoUri);

  const hashedPassword = await bcrypt.hash(adminPassword, 10);
  const emailRegex = new RegExp(`^${adminEmail.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
  const existing = await User.findOne({ email: emailRegex });

  if (existing) {
    existing.name = adminName;
    existing.email = adminEmail;
    existing.role = 'admin';
    existing.password = hashedPassword;
    await existing.save();
    console.log(`Updated existing admin user: ${adminEmail}`);
  } else {
    await User.create({
      name: adminName,
      email: adminEmail,
      password: hashedPassword,
      role: 'admin',
    });
    console.log(`Created new admin user: ${adminEmail}`);
  }

  console.log('Admin seed complete.');
}

seedAdmin()
  .catch((err) => {
    console.error('Admin seed failed:', err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      await mongoose.connection.close();
    } catch (e) {
      // ignore close errors
    }
  });
