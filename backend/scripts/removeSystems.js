/**
 * Remove specific IT systems by systemId (e.g. duplicates).
 * Usage: node scripts/removeSystems.js BYL-System-12 BYL-System-13
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const ITSystem = require('../models/ITSystem');

const targets = process.argv.slice(2).length
    ? process.argv.slice(2)
    : ['BYL-System-12', 'BYL-System-13'];

async function main() {
    await mongoose.connect(process.env.MONGO_URI);
    for (const systemId of targets) {
        const system = await ITSystem.findOne({
            systemId: { $regex: new RegExp(`^${systemId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
        });
        if (!system) {
            console.log(`Not found: ${systemId}`);
            continue;
        }
        await ITSystem.findByIdAndDelete(system._id);
        console.log(`Deleted: ${system.systemId} (${system._id})`);
    }
    await mongoose.disconnect();
    console.log('Done.');
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
