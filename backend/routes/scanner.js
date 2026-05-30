const express = require('express');
const rateLimit = require('express-rate-limit');
const ITSystem = require('../models/ITSystem');
const systemAudit = require('../services/systemAuditService');
const {
  parseScanPayload,
  buildScannerPayload,
} = require('../services/scannerPayloadService');

const router = express.Router();

const scannerLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.SCANNER_RATE_LIMIT_MAX || 120),
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many scan requests. Please try again later.' },
});

router.use(scannerLimiter);

function optionalScannerKey(req, res, next) {
  const requiredKey = process.env.SCANNER_API_KEY;
  if (!requiredKey) return next();
  const provided = req.get('X-Scanner-Key') || req.query.key;
  if (provided !== requiredKey) {
    return res.status(401).json({ message: 'Invalid scanner API key.' });
  }
  return next();
}

router.use(optionalScannerKey);

function populateSystemQuery(query) {
  return query
    .populate('assignedTo', 'name email employeeId seatNumber domain')
    .populate('allocation');
}

async function loadSystemPayload(system) {
  const timeline = await systemAudit.getTimeline(system._id, { limit: 15 });
  return buildScannerPayload(system, { timeline: timeline.events || [] });
}

async function findSystemById(id) {
  return populateSystemQuery(ITSystem.findById(id)).lean();
}

async function findSystemByCode(code) {
  const trimmed = String(code || '').trim();
  if (!trimmed) return null;
  return populateSystemQuery(
    ITSystem.findOne({ systemId: new RegExp(`^${trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') })
  ).lean();
}

// GET /api/scanner/health
router.get('/health', (req, res) => {
  res.json({ ok: true, service: 'asset-scanner', version: '1.0.0' });
});

// GET /api/scanner/resolve?q=...
router.get('/resolve', async (req, res) => {
  try {
    const raw = req.query.q || req.query.url || req.query.text;
    if (!raw) {
      return res.status(400).json({ message: 'Missing query parameter q.' });
    }

    const parsed = parseScanPayload(raw);
    if (!parsed) {
      return res.status(400).json({ message: 'Could not parse scan payload.' });
    }

    const system =
      parsed.kind === 'id'
        ? await findSystemById(parsed.value)
        : await findSystemByCode(parsed.value);

    if (!system) {
      return res.status(404).json({ message: 'System not found.', parsed });
    }

    res.json(await loadSystemPayload(system));
  } catch (err) {
    console.error('GET /api/scanner/resolve error:', err);
    res.status(500).json({ message: 'Could not resolve scan.' });
  }
});

// GET /api/scanner/systems/:id
router.get('/systems/:id', async (req, res) => {
  try {
    const system = await findSystemById(req.params.id);
    if (!system) return res.status(404).json({ message: 'System not found.' });
    res.json(await loadSystemPayload(system));
  } catch (err) {
    console.error('GET /api/scanner/systems/:id error:', err);
    res.status(500).json({ message: 'Could not load system.' });
  }
});

// GET /api/scanner/by-code/:code
router.get('/by-code/:code', async (req, res) => {
  try {
    const system = await findSystemByCode(req.params.code);
    if (!system) return res.status(404).json({ message: 'System not found.' });
    res.json(await loadSystemPayload(system));
  } catch (err) {
    console.error('GET /api/scanner/by-code error:', err);
    res.status(500).json({ message: 'Could not load system.' });
  }
});

module.exports = router;
