const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const User = require('../models/User');

const ADMIN = {
  name: 'Portal Admin',
  email: 'newadmin@portal.io',
  password: 'Byline@2026',
  employeeId: 'PORTAL-ADMIN001',
  seatNumber: 'A-001',
  role: 'admin',
};

async function seedAdmin() {
  const uri = process.env.MONGO_URI || process.env.MONGODB_URI;
  if (!uri) {
    console.error('MONGO_URI is not set in backend/.env');
    process.exit(1);
  }

  await mongoose.connect(uri);

  const salt = await bcrypt.genSalt(10);
  const hashedPassword = await bcrypt.hash(ADMIN.password, salt);

  const existing = await User.findOne({ email: ADMIN.email });

  if (existing) {
    existing.name = ADMIN.name;
    existing.password = hashedPassword;
    existing.role = ADMIN.role;
    existing.employeeId = existing.employeeId || ADMIN.employeeId;
    existing.seatNumber = ADMIN.seatNumber;
    await existing.save();
    console.log(`Updated admin: ${ADMIN.email}`);
  } else {
    await User.create({
      name: ADMIN.name,
      email: ADMIN.email,
      password: hashedPassword,
      employeeId: ADMIN.employeeId,
      seatNumber: ADMIN.seatNumber,
      role: ADMIN.role,
    });
    console.log(`Created admin: ${ADMIN.email}`);
  }

  await mongoose.disconnect();
  process.exit(0);
}

seedAdmin().catch((err) => {
  console.error('Seed admin failed:', err);
  process.exit(1);
});
