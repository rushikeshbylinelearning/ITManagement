const csv = require('csv-parser');
const { parse } = require('json2csv');
const csvtojson = require('csvtojson');
const fs = require('fs');

/**
 * CSV import/export helper functions
 */

/**
 * Parse CSV file to JSON
 */
async function parseCSVFile(filePath) {
  try {
    const results = [];
    
    return new Promise((resolve, reject) => {
      fs.createReadStream(filePath)
        .pipe(csv())
        .on('data', (data) => results.push(data))
        .on('end', () => resolve(results))
        .on('error', (error) => reject(error));
    });
  } catch (error) {
    console.error('Error parsing CSV file:', error);
    throw new Error('Failed to parse CSV file');
  }
}

/**
 * Parse CSV string to JSON
 */
async function parseCSVString(csvString) {
  try {
    const jsonArray = await csvtojson().fromString(csvString);
    return jsonArray;
  } catch (error) {
    console.error('Error parsing CSV string:', error);
    throw new Error('Failed to parse CSV string');
  }
}

/**
 * Convert JSON to CSV string
 */
function jsonToCSV(data, fields = null) {
  try {
    if (!Array.isArray(data) || data.length === 0) {
      throw new Error('Data must be a non-empty array');
    }
    
    // Auto-detect fields if not provided
    if (!fields) {
      fields = Object.keys(data[0]);
    }
    
    const csv = parse(data, { fields });
    return csv;
  } catch (error) {
    console.error('Error converting JSON to CSV:', error);
    throw new Error('Failed to convert to CSV');
  }
}

/**
 * Validate CSV headers
 */
function validateCSVHeaders(actualHeaders, requiredHeaders) {
  const missing = [];
  
  for (const required of requiredHeaders) {
    if (!actualHeaders.includes(required)) {
      missing.push(required);
    }
  }
  
  if (missing.length > 0) {
    return {
      valid: false,
      missing,
      message: `Missing required columns: ${missing.join(', ')}`,
    };
  }
  
  return { valid: true };
}

/**
 * Sanitize CSV row data
 */
function sanitizeCSVRow(row) {
  const sanitized = {};
  
  for (const key in row) {
    let value = row[key];
    
    // Trim whitespace
    if (typeof value === 'string') {
      value = value.trim();
    }
    
    // Convert empty strings to null
    if (value === '') {
      value = null;
    }
    
    sanitized[key] = value;
  }
  
  return sanitized;
}

/**
 * Export inventory items to CSV
 */
function exportInventoryToCSV(items) {
  const fields = [
    'itemCode',
    'name',
    'category',
    'subcategory',
    'quantity',
    'unit',
    'unitPrice',
    'totalValue',
    'supplier',
    'status',
    'warehouse',
    'shelf',
    'bin',
  ];
  
  const data = items.map((item) => ({
    itemCode: item.itemCode,
    name: item.name,
    category: item.category,
    subcategory: item.subcategory || '',
    quantity: item.quantity,
    unit: item.unit,
    unitPrice: item.unitPrice || '',
    totalValue: item.totalValue || '',
    supplier: item.supplier || '',
    status: item.status,
    warehouse: item.warehouse || '',
    shelf: item.shelf || '',
    bin: item.bin || '',
  }));
  
  return jsonToCSV(data, fields);
}

/**
 * Export assets to CSV
 */
function exportAssetsToCSV(assets) {
  const fields = [
    'assetId',
    'name',
    'category',
    'type',
    'brand',
    'model',
    'serialNumber',
    'status',
    'condition',
    'assignedTo',
    'location',
    'purchaseDate',
    'warrantyExpiry',
  ];
  
  const data = assets.map((asset) => ({
    assetId: asset.assetId,
    name: asset.name,
    category: asset.category,
    type: asset.type || '',
    brand: asset.brand || '',
    model: asset.model || '',
    serialNumber: asset.serialNumber || '',
    status: asset.status,
    condition: asset.condition,
    assignedTo: asset.assignedTo?.name || '',
    location: asset.location || '',
    purchaseDate: asset.purchaseDate ? new Date(asset.purchaseDate).toISOString().split('T')[0] : '',
    warrantyExpiry: asset.warrantyExpiry ? new Date(asset.warrantyExpiry).toISOString().split('T')[0] : '',
  }));
  
  return jsonToCSV(data, fields);
}

/**
 * Export systems to CSV
 */
function exportSystemsToCSV(systems) {
  const fields = [
    'systemId',
    'name',
    'type',
    'status',
    'assignedTo',
    'department',
    'location',
    'ipAddress',
    'hostname',
    'processor',
    'ram',
    'storage',
  ];
  
  const data = systems.map((system) => ({
    systemId: system.systemId,
    name: system.name,
    type: system.type,
    status: system.status,
    assignedTo: system.assignedTo?.name || '',
    department: system.department || '',
    location: system.location || '',
    ipAddress: system.ipAddress || '',
    hostname: system.hostname || '',
    processor: system.specifications?.processor || '',
    ram: system.specifications?.ram || '',
    storage: system.specifications?.storage || '',
  }));
  
  return jsonToCSV(data, fields);
}

/**
 * Export tickets to CSV
 */
function exportTicketsToCSV(tickets) {
  const fields = [
    'ticketNumber',
    'title',
    'category',
    'priority',
    'status',
    'requestedBy',
    'assignedTo',
    'createdAt',
    'resolvedDate',
    'resolutionTime',
  ];
  
  const data = tickets.map((ticket) => ({
    ticketNumber: ticket.ticketNumber,
    title: ticket.title,
    category: ticket.category,
    priority: ticket.priority,
    status: ticket.status,
    requestedBy: ticket.requestedBy?.name || '',
    assignedTo: ticket.assignedTo?.name || '',
    createdAt: new Date(ticket.createdAt).toISOString(),
    resolvedDate: ticket.resolvedDate ? new Date(ticket.resolvedDate).toISOString() : '',
    resolutionTime: ticket.resolutionTime ? `${ticket.resolutionTime} min` : '',
  }));
  
  return jsonToCSV(data, fields);
}

module.exports = {
  parseCSVFile,
  parseCSVString,
  jsonToCSV,
  validateCSVHeaders,
  sanitizeCSVRow,
  exportInventoryToCSV,
  exportAssetsToCSV,
  exportSystemsToCSV,
  exportTicketsToCSV,
};
