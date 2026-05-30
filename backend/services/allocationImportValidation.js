const InventoryItem = require('../models/InventoryItem');

/** Allocation field → IT inventory component type */
const SERIAL_FIELD_RULES = [
    { allocField: 'monitorSerialNo', makeField: 'monitorMake', componentType: 'Monitor', label: 'Monitor' },
    { allocField: 'monitorSerialNo2', makeField: 'monitorMake2', componentType: 'Monitor', label: 'Monitor 2' },
    { allocField: 'kbSerialNo', makeField: 'keyboardMake', componentType: 'Keyboard', label: 'Keyboard' },
    { allocField: 'mouseSerialNo', makeField: 'mouseMake', componentType: 'Mouse', label: 'Mouse' },
    { allocField: 'upsSerialNo', makeField: 'upsMake', componentType: 'UPS', label: 'UPS' },
    { allocField: 'cpuSerialNo', makeField: 'cpuBox', componentType: 'CPU', label: 'CPU' },
    { allocField: 'penTabSn', makeField: 'penTabMake', componentType: 'Pen Tab', label: 'Pen Tab' },
    { allocField: 'headphoneSn', makeField: 'headphoneMake', componentType: 'Headphone', label: 'Headphone' },
    { allocField: 'laptopSerialNo', makeField: 'laptopMake', componentType: 'Laptop', label: 'Laptop' },
];

async function buildInventorySerialMap() {
    const items = await InventoryItem.find().lean();
    const map = new Map();
    for (const item of items) {
        const key = String(item.serialNumber || '').trim().toLowerCase();
        if (key) map.set(key, item);
    }
    return map;
}

function applyInventoryItemToFields(enriched, rule, item) {
    enriched[rule.allocField] = String(item.serialNumber).trim();
    if (item.brand) enriched[rule.makeField] = item.brand;
    if (rule.componentType === 'CPU' && item.specifications) {
        if (item.specifications.processor) enriched.processor = item.specifications.processor;
        if (item.specifications.graphicCard) enriched.gpu = item.specifications.graphicCard;
        if (item.specifications.ram) enriched.ram = item.specifications.ram;
        if (item.specifications.storage) enriched.hdd = item.specifications.storage;
    }
    if (rule.componentType === 'Laptop' && item.brand) {
        enriched.laptopMake = item.brand;
    }
}

/**
 * Validates Excel serial numbers against IT inventory and enriches make/spec from inventory.
 */
function validateAndEnrichAllocationFields(excelFields, userId, inventoryMap) {
    const errors = [];
    const warnings = [];
    const enriched = { ...excelFields };

    let serialsInSheet = 0;
    let serialsValidated = 0;

    for (const rule of SERIAL_FIELD_RULES) {
        const rawSerial = String(excelFields[rule.allocField] || '').trim();
        if (!rawSerial) continue;

        serialsInSheet += 1;
        const item = inventoryMap.get(rawSerial.toLowerCase());

        if (!item) {
            errors.push(`${rule.label} serial "${rawSerial}" not found in IT inventory`);
            delete enriched[rule.allocField];
            if (rule.makeField) delete enriched[rule.makeField];
            continue;
        }

        if (item.componentType !== rule.componentType) {
            errors.push(
                `${rule.label} serial "${rawSerial}" is registered as ${item.componentType} in inventory, not ${rule.componentType}`
            );
            delete enriched[rule.allocField];
            continue;
        }

        if (item.status === 'Assigned' && item.assignedTo && String(item.assignedTo) !== String(userId)) {
            errors.push(`${rule.label} serial "${rawSerial}" is already assigned to another employee in inventory`);
            delete enriched[rule.allocField];
            continue;
        }

        if (item.status === 'In-Repair' || item.status === 'Retired') {
            errors.push(`${rule.label} serial "${rawSerial}" is ${item.status} in inventory and cannot be assigned`);
            delete enriched[rule.allocField];
            continue;
        }

        applyInventoryItemToFields(enriched, rule, item);
        serialsValidated += 1;
    }

    const hasPrimaryAsset = Boolean(
        (enriched.cpuSerialNo && inventoryMap.has(String(enriched.cpuSerialNo).toLowerCase()))
        || (enriched.laptopSerialNo && inventoryMap.has(String(enriched.laptopSerialNo).toLowerCase()))
    );

    if (serialsInSheet > 0 && serialsValidated === 0) {
        errors.push('No equipment serials from this row exist in IT inventory');
    }

    if (serialsInSheet > 0 && !hasPrimaryAsset) {
        warnings.push('No CPU or Laptop serial from inventory — system will use allocation reference only');
    }

    return {
        valid: errors.length === 0,
        errors,
        warnings,
        enriched,
        serialsInSheet,
        serialsValidated,
        hasPrimaryAsset,
    };
}

module.exports = {
    SERIAL_FIELD_RULES,
    buildInventorySerialMap,
    validateAndEnrichAllocationFields,
};
