const mongoose = require('mongoose');
const path = require('path');

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const InventoryItem = require('../models/InventoryItem');

/**
 * Normalize device type to standard category
 */
function normalizeCategory(deviceName) {
  if (!deviceName) return 'Other';
  
  const text = String(deviceName).toLowerCase().trim();
  
  // Map device names to standard categories
  if (text.includes('cpu') || text.includes('cabinet')) return 'CPU';
  if (text.includes('monitor')) return 'Monitors';
  if (text.includes('keyboard')) return 'Keyboards';
  if (text.includes('mouse')) return 'Mouse';
  if (text.includes('cable')) return 'Cables';
  if (text.includes('ups')) return 'UPS';
  if (text.includes('headphone') || text.includes('headset')) return 'Headphones';
  if (text.includes('pen tab')) return 'Pen Tablets';
  if (text.includes('laptop')) return 'Laptops';
  if (text.includes('nas')) return 'NAS';
  if (text.includes('network') || text.includes('router') || text.includes('switch')) return 'Networking';
  if (text.includes('storage') || text.includes('hdd') || text.includes('ssd')) return 'Storage';
  if (text.includes('printer')) return 'Printers';
  if (text.includes('accessory') || text.includes('accessories')) return 'Accessories';
  if (text.includes('consumable')) return 'Consumables';
  
  // Return original if no match
  return deviceName;
}

async function normalizeAllCategories() {
  try {
    console.log('Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGO_URI);
    console.log('Connected successfully\n');

    // Get all inventory items
    const items = await InventoryItem.find({});
    console.log(`Found ${items.length} inventory items\n`);

    let updated = 0;
    let unchanged = 0;
    const changes = [];

    for (const item of items) {
      const oldCategory = item.category;
      const newCategory = normalizeCategory(item.deviceType || item.category || item.name);
      
      if (oldCategory !== newCategory) {
        item.category = newCategory;
        await item.save();
        updated++;
        changes.push({
          id: item._id,
          name: item.name,
          deviceType: item.deviceType,
          oldCategory,
          newCategory,
        });
      } else {
        unchanged++;
      }
    }

    console.log('='.repeat(60));
    console.log('NORMALIZATION COMPLETE');
    console.log('='.repeat(60));
    console.log(`Total items: ${items.length}`);
    console.log(`Updated: ${updated}`);
    console.log(`Unchanged: ${unchanged}`);
    console.log('');

    if (changes.length > 0) {
      console.log('Changes made:');
      console.log('-'.repeat(60));
      for (const change of changes) {
        console.log(`${change.name} (${change.deviceType || 'N/A'})`);
        console.log(`  "${change.oldCategory}" → "${change.newCategory}"`);
      }
    }

    console.log('\nDone!');
  } catch (error) {
    console.error('Error normalizing categories:', error);
    process.exitCode = 1;
  } finally {
    await mongoose.connection.close();
  }
}

normalizeAllCategories();
