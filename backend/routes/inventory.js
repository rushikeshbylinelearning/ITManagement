// routes/inventory.js

const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const InventoryItem = require('../models/InventoryItem');
const ComponentType = require('../models/ComponentType');
const { protect, authorize } = require('../middleware/auth');
const {
  buildSerialsInUseMap,
  isInventoryItemAvailable,
} = require('../services/inventoryAllocationSync');

// ✅ SECURED: All inventory management routes are now protected and restricted
// to admins and technicians. This single line replaces the old middleware.
router.use(protect, authorize('admin', 'technician'));

// PUT (Update) multiple inventory items in bulk
router.put('/bulk-update', async (req, res) => {
    const { ids, field, value } = req.body;
    const allowedBulkUpdateFields = ['status', 'purchaseDate', 'warrantyYears', 'isWarrantyRegistered'];
    if (!allowedBulkUpdateFields.includes(field)) {
        return res.status(400).json({ msg: `Bulk update for field '${field}' is not allowed.` });
    }
    if (!ids || !Array.isArray(ids) || ids.length === 0) {
        return res.status(400).json({ msg: 'Item IDs must be provided as a non-empty array.' });
    }
    try {
        const updatePayload = { $set: { [field]: value } };
        if (field === 'status' && value !== 'Assigned') {
            updatePayload.$set.assignedTo = null;
        }
        const result = await InventoryItem.updateMany( { _id: { $in: ids } }, updatePayload );
        res.json({ msg: `${result.nModified} items updated successfully.` });
    } catch (err) {
        console.error('Error during bulk inventory update:', err.message);
        res.status(500).send('Server Error');
    }
});

// POST (Delete) multiple inventory items in bulk
router.post('/bulk-delete', async (req, res) => {
    const { ids } = req.body;
    if (!ids || !Array.isArray(ids) || ids.length === 0) {
        return res.status(400).json({ msg: 'Item IDs must be provided as a non-empty array.' });
    }
    try {
        const assignedItems = await InventoryItem.find({ _id: { $in: ids }, status: 'Assigned' });
        if (assignedItems.length > 0) {
            return res.status(400).json({ msg: `Cannot delete. ${assignedItems.length} of the selected items are currently assigned. Please de-allocate them first.` });
        }
        const result = await InventoryItem.deleteMany({ _id: { $in: ids } });
        if (result.deletedCount === 0) {
            return res.status(404).json({ msg: 'No matching items found to delete.' });
        }
        res.json({ msg: `${result.deletedCount} items deleted successfully.` });
    } catch (err) {
        console.error('Error during bulk inventory deletion:', err.message);
        res.status(500).send('Server Error');
    }
});

// GET count of items
router.get('/count', async (req, res) => {
    try {
        const count = await InventoryItem.countDocuments();
        res.json({ count });
    } catch (error) {
        res.status(500).json({ msg: 'Server error' });
    }
});

// GET inventory items that are truly available (not on any allocation record)
router.get('/unassigned', async (req, res) => {
    try {
        const excludeAllocationId = req.query.excludeAllocationId || null;
        const serialsInUse = await buildSerialsInUseMap(excludeAllocationId);
        const candidates = await InventoryItem.find({ status: 'Unassigned' })
            .sort({ componentType: 1, brand: 1 })
            .lean();

        const available = candidates.filter((item) =>
            isInventoryItemAvailable(item, serialsInUse)
        );

        res.json(available);
    } catch (err) {
        console.error('Error fetching unassigned inventory:', err.message);
        res.status(500).send('Server Error');
    }
});

// GET all inventory items
router.get('/', async (req, res) => {
    try {
        const items = await InventoryItem.find().populate('assignedTo', 'name email').sort({ componentType: 1, createdAt: -1 });
        res.json(items);
    } catch (err) {
        console.error('Error fetching inventory:', err.message);
        res.status(500).send('Server Error');
    }
});

// GET single inventory item by ID
router.get('/:id', async (req, res) => {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({ msg: `Invalid item ID format: ${req.params.id}`});
    }
    try {
        const item = await InventoryItem.findById(req.params.id).populate('assignedTo', 'name email');
        if (!item) return res.status(404).json({ msg: 'Item not found' });
        res.json(item);
    } catch (err) {
        console.error('Error fetching inventory item:', err.message);
        res.status(500).send('Server Error');
    }
});

// POST (Add) a new inventory item
router.post('/', async (req, res) => {
    try {
        const { componentType, serialNumber } = req.body;
        if (componentType) {
            const typeExists = await ComponentType.findOne({ name: componentType });
            if (!typeExists) {
                return res.status(400).json({ msg: `Component type '${componentType}' is not recognized.` });
            }
        }
        if (serialNumber) {
            const snExists = await InventoryItem.findOne({ serialNumber });
            if (snExists) return res.status(409).json({ msg: `Serial number '${serialNumber}' already exists.` });
        }
        const newItem = new InventoryItem(req.body);
        await newItem.save();
        const populatedItem = await InventoryItem.findById(newItem._id).populate('assignedTo', 'name email');
        res.status(201).json(populatedItem);
    } catch (err) {
        console.error('Error adding inventory item:', err.message);
        res.status(500).send('Server Error');
    }
});

// PUT (Update) an inventory item by ID
router.put('/:id', async (req, res) => {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({ msg: `Invalid item ID format: ${req.params.id}`});
    }
    try {
        const { componentType, serialNumber } = req.body;
        if (componentType) {
            const typeExists = await ComponentType.findOne({ name: componentType });
            if (!typeExists) return res.status(400).json({ msg: `Component type '${componentType}' is not recognized.` });
        }
        if (serialNumber) {
            const snExists = await InventoryItem.findOne({ serialNumber, _id: { $ne: req.params.id } });
            if (snExists) return res.status(409).json({ msg: `Serial number '${serialNumber}' is already in use by another item.` });
        }
        const updatedItem = await InventoryItem.findByIdAndUpdate(req.params.id, req.body, { new: true }).populate('assignedTo', 'name email');
        if (!updatedItem) return res.status(404).json({ msg: 'Item not found' });
        res.json(updatedItem);
    } catch (err) {
        console.error('Error updating inventory item:', err.message);
        res.status(500).send('Server Error');
    }
});

// DELETE an inventory item by ID
router.delete('/:id', async (req, res) => {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({ msg: `Invalid item ID format: ${req.params.id}`});
    }
    try {
        const item = await InventoryItem.findById(req.params.id);
        if (!item) return res.status(404).json({ msg: 'Item not found' });
        if (item.status === 'Assigned') {
            return res.status(400).json({ msg: 'Cannot delete an assigned item. Please de-allocate it first.' });
        }
        await InventoryItem.findByIdAndDelete(req.params.id);
        res.json({ msg: 'Item deleted successfully', id: req.params.id });
    } catch (err) {
        console.error('Error deleting inventory item:', err.message);
        res.status(500).send('Server Error');
    }
});

module.exports = router;