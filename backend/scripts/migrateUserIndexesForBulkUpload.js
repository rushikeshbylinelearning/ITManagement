require('dotenv').config();
const mongoose = require('mongoose');

async function recreateUserIndexes() {
  await mongoose.connect(process.env.MONGO_URI);
  const collection = mongoose.connection.collection('users');

  const indexes = await collection.indexes();
  const byName = new Map(indexes.map((idx) => [idx.name, idx]));

  if (byName.has('email_1')) {
    await collection.dropIndex('email_1');
    console.log('Dropped index: email_1');
  }
  if (byName.has('employeeId_1')) {
    await collection.dropIndex('employeeId_1');
    console.log('Dropped index: employeeId_1');
  }

  await collection.createIndex(
    { email: 1 },
    {
      name: 'email_1',
      unique: true,
      partialFilterExpression: { email: { $type: 'string' } },
    }
  );
  console.log('Created partial unique index: email_1');

  await collection.createIndex(
    { employeeId: 1 },
    {
      name: 'employeeId_1',
      unique: true,
      partialFilterExpression: { employeeId: { $type: 'string' } },
    }
  );
  console.log('Created partial unique index: employeeId_1');

  await mongoose.connection.close();
}

recreateUserIndexes().catch(async (err) => {
  console.error('User index migration failed:', err);
  try {
    await mongoose.connection.close();
  } catch (_) {
    // no-op
  }
  process.exit(1);
});
