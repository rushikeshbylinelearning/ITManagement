const ITSystem = require('../models/ITSystem');

async function collectTrackedSerials() {
  const systems = await ITSystem.find()
    .select('primarySerialNumber peripherals')
    .lean();

  const serials = new Set();
  for (const s of systems) {
    if (s.primarySerialNumber) {
      serials.add(s.primarySerialNumber.trim().toLowerCase());
    }
    const p = s.peripherals || {};
    for (const v of Object.values(p)) {
      if (v && typeof v === 'string' && v.trim()) {
        serials.add(v.trim().toLowerCase());
      }
    }
  }
  return serials;
}

function serialIsTracked(serials, serialNumber) {
  if (!serialNumber || typeof serialNumber !== 'string') return false;
  return serials.has(serialNumber.trim().toLowerCase());
}

module.exports = { collectTrackedSerials, serialIsTracked };
