const SystemCounter = require('../models/SystemCounter');

const PREFIX = 'BYL-System-';

async function getNextSystemId() {
  const counter = await SystemCounter.findByIdAndUpdate(
    'systemId',
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  );
  return `${PREFIX}${counter.seq}`;
}

async function syncCounterFromExisting(maxNum) {
  if (!maxNum || maxNum < 1) return;
  await SystemCounter.findByIdAndUpdate(
    'systemId',
    { $max: { seq: maxNum } },
    { upsert: true }
  );
}

function parseSystemNumber(systemId) {
  const match = /^BYL-System-(\d+)$/i.exec(systemId || '');
  return match ? parseInt(match[1], 10) : null;
}

module.exports = { getNextSystemId, syncCounterFromExisting, parseSystemNumber, PREFIX };
