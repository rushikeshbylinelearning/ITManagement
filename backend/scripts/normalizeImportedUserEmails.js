const path = require('path');
const mongoose = require('mongoose');

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const User = require('../models/User');
const { selectUniqueBylineEmail } = require('../utils/userEmail');

async function run() {
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is not configured');
  const applyChanges = process.argv.includes('--apply');
  await mongoose.connect(process.env.MONGO_URI);

  const [placeholderUsers, retainedUsers] = await Promise.all([
    User.find({ email: /@reference\.local$/i })
      .select('_id name email createdAt')
      .sort({ createdAt: 1, _id: 1 })
      .lean(),
    User.find({ email: { $not: /@reference\.local$/i } }).select('email').lean(),
  ]);

  const usedEmails = new Set(
    retainedUsers.map((user) => String(user.email).toLowerCase())
  );
  const updates = placeholderUsers.map((user) => {
    const email = selectUniqueBylineEmail(user.name, usedEmails);
    usedEmails.add(email);
    return {
      updateOne: {
        filter: { _id: user._id, email: user.email },
        update: { $set: { email } },
      },
    };
  });

  console.log(`Found ${placeholderUsers.length} generated placeholder email(s).`);
  if (!applyChanges) {
    console.log('Dry run complete. Use --apply to update the database.');
    return;
  }

  if (!updates.length) {
    console.log('No email addresses required updating.');
    return;
  }

  const result = await User.bulkWrite(updates, { ordered: true });
  console.log(`Updated ${result.modifiedCount} user email address(es).`);
}

run()
  .catch((error) => {
    console.error('Email normalization failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.connection.close();
  });
