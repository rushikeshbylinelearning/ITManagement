require('dotenv').config();
const mongoose = require('mongoose');

async function main() {
  await mongoose.connect(process.env.MONGO_URI);
  const Allocation = require('../models/Allocation');
  const ITSystem = require('../models/ITSystem');
  const InventoryItem = require('../models/InventoryItem');
  const Asset = require('../models/Asset');

  const [allocCount, systemCount, invCount, assetCount, invByType] = await Promise.all([
    Allocation.countDocuments(),
    ITSystem.countDocuments(),
    InventoryItem.countDocuments(),
    Asset.countDocuments(),
    InventoryItem.aggregate([
      { $group: { _id: '$componentType', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
  ]);

  const linkedIds = await ITSystem.distinct('allocation');
  const unlinkedAllocs = await Allocation.countDocuments({
    _id: { $nin: linkedIds.filter(Boolean) },
  });

  const cpuLaptop = await InventoryItem.find({
    componentType: { $in: [/cpu/i, /laptop/i, /desktop/i, /workstation/i] },
  }).select('componentType serialNumber status assignedTo');

  const unassignedInv = await InventoryItem.countDocuments({ status: 'Unassigned' });

  console.log(JSON.stringify({
    allocations: allocCount,
    itSystems: systemCount,
    inventoryItems: invCount,
    legacyAssets: assetCount,
    unlinkedAllocations: unlinkedAllocs,
    unassignedInventory: unassignedInv,
    inventoryByType: invByType,
    cpuLaptopCount: cpuLaptop.length,
  }, null, 2));

  await mongoose.disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
