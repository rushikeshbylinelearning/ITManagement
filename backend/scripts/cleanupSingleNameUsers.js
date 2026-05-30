require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');
const Allocation = require('../models/Allocation');
const InventoryItem = require('../models/InventoryItem');

const KEEP_SINGLE_NAMES = new Set(['amol']);
const SERIAL_FIELDS = [
  'monitorSerialNo',
  'monitorSerialNo2',
  'kbSerialNo',
  'mouseSerialNo',
  'upsSerialNo',
  'cpuSerialNo',
  'penTabSn',
  'headphoneSn',
  'laptopSerialNo',
];

const tokenizeName = (name) =>
  String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

async function cleanupSingleNameUsers() {
  await mongoose.connect(process.env.MONGO_URI);

  const users = await User.find().select('_id name').lean();
  const candidates = users.filter((u) => {
    const tokens = tokenizeName(u.name);
    if (tokens.length !== 1) return false;
    return !KEEP_SINGLE_NAMES.has(tokens[0].toLowerCase());
  });

  let deletedUsers = 0;
  let deletedAllocations = 0;
  let inventoryUnassigned = 0;

  for (const user of candidates) {
    const allocation = await Allocation.findOne({ user: user._id });
    if (allocation) {
      const serialsToUnassign = SERIAL_FIELDS.map((field) => allocation[field]).filter(
        (sn) => sn && typeof sn === 'string' && sn.trim()
      );
      if (serialsToUnassign.length > 0) {
        const inventoryResult = await InventoryItem.updateMany(
          { serialNumber: { $in: serialsToUnassign } },
          { $set: { status: 'Unassigned' }, $unset: { assignedTo: '' } }
        );
        inventoryUnassigned += inventoryResult.modifiedCount || 0;
      }
      await Allocation.findByIdAndDelete(allocation._id);
      deletedAllocations += 1;
    }

    await User.findByIdAndDelete(user._id);
    deletedUsers += 1;
  }

  const remainingUsers = await User.countDocuments();
  console.log(
    JSON.stringify(
      {
        deletedUsers,
        deletedAllocations,
        inventoryUnassigned,
        remainingUsers,
      },
      null,
      2
    )
  );

  await mongoose.connection.close();
}

cleanupSingleNameUsers().catch(async (err) => {
  console.error('Cleanup failed:', err);
  try {
    await mongoose.connection.close();
  } catch (_) {
    // no-op
  }
  process.exit(1);
});
