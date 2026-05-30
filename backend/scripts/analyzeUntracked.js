require('dotenv').config();
const mongoose = require('mongoose');

async function main() {
  await mongoose.connect(process.env.MONGO_URI);
  const ITSystem = require('../models/ITSystem');
  const InventoryItem = require('../models/InventoryItem');

  const systems = await ITSystem.find().select('primarySerialNumber peripherals').lean();
  const serials = new Set();
  for (const s of systems) {
    if (s.primarySerialNumber) serials.add(s.primarySerialNumber.trim().toLowerCase());
    const p = s.peripherals || {};
    for (const v of Object.values(p)) {
      if (v && typeof v === 'string') serials.add(v.trim().toLowerCase());
    }
  }

  const cpus = await InventoryItem.find({
    componentType: { $in: ['CPU', 'Laptop'] },
  }).select('serialNumber status assignedTo componentType brand specifications').lean();

  const notTracked = cpus.filter(
    (c) => !serials.has(c.serialNumber.trim().toLowerCase())
  );

  console.log(JSON.stringify({
    trackedSerials: serials.size,
    cpuLaptopInInventory: cpus.length,
    notYetITSystem: notTracked.length,
    byStatus: notTracked.reduce((acc, c) => {
      acc[c.status] = (acc[c.status] || 0) + 1;
      return acc;
    }, {}),
    samples: notTracked.slice(0, 8).map((c) => ({
      serial: c.serialNumber,
      type: c.componentType,
      status: c.status,
      brand: c.brand,
    })),
  }, null, 2));

  await mongoose.disconnect();
}

main();
