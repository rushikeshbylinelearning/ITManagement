require('dotenv').config();
const mongoose = require('mongoose');
const SystemAuditEvent = require('../models/SystemAuditEvent');

async function removeMay19Logs() {
  await mongoose.connect(process.env.MONGO_URI);

  const start = new Date('2026-05-19T00:00:00.000Z');
  const end = new Date('2026-05-20T00:00:00.000Z');

  const query = { createdAt: { $gte: start, $lt: end } };

  const count = await SystemAuditEvent.countDocuments(query);
  const preview = await SystemAuditEvent.find(query)
    .select('systemIdLabel eventType title createdAt')
    .sort({ createdAt: 1 })
    .limit(10)
    .lean();

  // Use native collection delete to intentionally bypass model immutability hooks
  // for this one-time admin cleanup operation.
  const result = await SystemAuditEvent.collection.deleteMany(query);

  console.log(
    JSON.stringify(
      {
        date: '2026-05-19',
        matchedCount: count,
        deletedCount: result.deletedCount || 0,
        previewFirst10: preview,
      },
      null,
      2
    )
  );

  await mongoose.connection.close();
}

removeMay19Logs().catch(async (err) => {
  console.error('Failed removing May 19 timeline logs:', err);
  try {
    await mongoose.connection.close();
  } catch (_) {
    // no-op
  }
  process.exit(1);
});
