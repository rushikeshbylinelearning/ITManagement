const path = require('path');
const mongoose = require('mongoose');

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const Allocation = require('../models/Allocation');

const OBSOLETE_INDEXES = ['user_1', 'employeeId_1'];

async function run() {
  await mongoose.connect(process.env.MONGO_URI);
  const indexes = await Allocation.collection.indexes();
  const existingNames = new Set(indexes.map((index) => index.name));

  for (const indexName of OBSOLETE_INDEXES) {
    if (existingNames.has(indexName)) {
      await Allocation.collection.dropIndex(indexName);
      console.log(`Dropped obsolete Allocation index: ${indexName}`);
    }
  }

  await Allocation.createIndexes();
  console.log('Allocation indexes are current.');
}

run()
  .catch((error) => {
    console.error('Allocation index migration failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.connection.close();
  });
