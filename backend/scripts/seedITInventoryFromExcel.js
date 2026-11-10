const path = require('path');
const mongoose = require('mongoose');
const XLSX = require('xlsx');

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const InventoryItem = require('../models/InventoryItem');

const DEFAULT_FILE = 'C:\\Users\\ADMIN\\Downloads\\IT Inventory.xlsx';
const SHEET_NAME = 'IT Inventory Allocated';
const IMPORT_SOURCE = 'IT Inventory.xlsx';

const clean = (value) => {
  if (value === undefined || value === null) return '';
  return String(value).trim();
};

const key = (value) =>
  clean(value)
    .toLowerCase()
    .replace(/\(.*?\)/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const categoryName = (device) => {
  const normalized = key(device);
  const categories = {
    'cpu cabinet': 'CPU',
    cpu: 'CPU',
    monitor: 'Monitors',
    keyboard: 'Keyboards',
    mouse: 'Mouse',
    ups: 'UPS',
    'pen tab': 'Pen Tablets',
    headphone: 'Headphones',
    headphones: 'Headphones',
    laptop: 'Laptops',
    nas: 'NAS',
  };
  return categories[normalized] || clean(device);
};

const parseDate = (value) => {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
  if (typeof value !== 'string' || !value.trim()) return undefined;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
};

const parseNumber = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
};

const parseBoolean = (value) => {
  if (typeof value === 'boolean') return value;
  return ['yes', 'true', 'registered', '1'].includes(key(value));
};

const compactObject = (value) =>
  Object.fromEntries(
    Object.entries(value).filter(([, field]) => field !== undefined && field !== '')
  );

function parseWorkbook(filePath) {
  const workbook = XLSX.readFile(filePath, { cellDates: true });
  const sheet = workbook.Sheets[SHEET_NAME];
  if (!sheet) throw new Error(`Sheet "${SHEET_NAME}" was not found`);

  const rows = XLSX.utils.sheet_to_json(sheet, {
    header: 1,
    raw: true,
    defval: null,
  });

  let headers = [];
  const records = [];

  rows.forEach((row, zeroBasedRow) => {
    const sourceRow = zeroBasedRow + 1;
    if (key(row[0]) === 'sr no') {
      headers = row.map(key);
      return;
    }

    const values = {};
    headers.forEach((header, index) => {
      if (header) values[header] = row[index];
    });

    const device = clean(values.device);
    if (!device || key(device) === 'device') return;

    const make = clean(values.make);
    const type = clean(values.type);
    const serial = clean(values['serial no']);
    const category = categoryName(device);
    const displayName = [make, type].filter(Boolean).join(' ') || category;

    const sourceSpecifications = compactObject({
      Type: type,
      'Source Serial Number': serial,
      Processor: clean(values.processor),
      'Graphic Card': clean(values['graphic card']),
      RAM: clean(values.ram),
      Storage: clean(values.storage),
      'Warranty Expiry (source)': clean(
        values['warranty expiry'] || values['warranty expiry days']
      ),
    });

    records.push({
      itemCode: `ITX-${String(sourceRow).padStart(4, '0')}`,
      name: displayName,
      category,
      subcategory: type || undefined,
      description: `${category} imported from ${IMPORT_SOURCE}`,
      quantity: 1,
      minStockLevel: 0,
      unit: 'piece',
      status: 'in-stock',
      brand: make || undefined,
      model: type || undefined,
      deviceId: clean(values['byline device id']) || undefined,
      serialNumber:
        serial && !['n/a', 'na', '-'].includes(serial.toLowerCase())
          ? serial
          : undefined,
      invoiceNumber: clean(values.invoice) || undefined,
      invoiceDate: parseDate(values['invoice date']),
      warrantyYears: parseNumber(values['warranty yrs']),
      warrantyExpiry: parseDate(values['warranty expiry']),
      warrantyRegistered: parseBoolean(values['warranty registered']),
      specifications: sourceSpecifications,
      notes: `Workbook row ${sourceRow}`,
      tags: ['excel-import', key(category).replace(/\s+/g, '-')],
      importSource: IMPORT_SOURCE,
      sourceRow,
      isActive: true,
    });
  });

  const serialCounts = records.reduce((counts, record) => {
    if (record.serialNumber) {
      const serialKey = record.serialNumber.toLowerCase();
      counts.set(serialKey, (counts.get(serialKey) || 0) + 1);
    }
    return counts;
  }, new Map());

  return records.map((record) => {
    if (
      record.serialNumber &&
      serialCounts.get(record.serialNumber.toLowerCase()) > 1
    ) {
      const { serialNumber, ...withoutDuplicateSerial } = record;
      return withoutDuplicateSerial;
    }
    return record;
  });
}

async function run() {
  const fileArgument = process.argv.find((arg) => !arg.startsWith('--') && arg.endsWith('.xlsx'));
  const filePath = path.resolve(fileArgument || DEFAULT_FILE);
  const dryRun = process.argv.includes('--dry-run');
  const records = parseWorkbook(filePath);
  const categoryCounts = records.reduce((counts, record) => {
    counts[record.category] = (counts[record.category] || 0) + 1;
    return counts;
  }, {});

  console.log(`Parsed ${records.length} inventory records from ${filePath}`);
  console.log('Categories:', categoryCounts);

  if (dryRun) {
    console.log('Dry run complete; database was not changed.');
    return;
  }

  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is not configured');
  await mongoose.connect(process.env.MONGO_URI);

  const result = await InventoryItem.bulkWrite(
    records.map((record) => ({
      updateOne: {
        filter: {
          $or: [
            { importSource: IMPORT_SOURCE, sourceRow: record.sourceRow },
            { itemCode: record.itemCode },
            ...(record.serialNumber
              ? [{ serialNumber: record.serialNumber }]
              : []),
          ],
        },
        update: { $set: record },
        upsert: true,
      },
    })),
    { ordered: false }
  );

  const totalImported = await InventoryItem.countDocuments({
    importSource: IMPORT_SOURCE,
  });

  console.log({
    matched: result.matchedCount,
    modified: result.modifiedCount,
    inserted: result.upsertedCount,
    totalImported,
  });
}

run()
  .catch((error) => {
    console.error('Inventory import failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.connection.close();
  });
