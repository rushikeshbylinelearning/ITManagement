const InventoryItem = require('../models/InventoryItem');
const HRInventoryItem = require('../models/HRInventoryItem');
const RoboticsInventory = require('../models/RoboticsInventory');
const Allocation = require('../models/Allocation');

/**
 * Inventory and Allocation synchronization service
 * Ensures inventory quantities stay in sync with allocations
 */

class InventoryAllocationSync {
  isSerializedAsset(item) {
    return (
      item?.trackingMode === 'individual' ||
      Boolean(item?.bylineDeviceId) ||
      Boolean(item?.serialNumber) ||
      Boolean(item?.deviceId)
    );
  }

  async markSerializedStatus(itemId, assetStatus) {
    const item = await InventoryItem.findById(itemId).lean();
    if (!item) {
      throw new Error('Inventory item not found');
    }
    if (!this.isSerializedAsset(item)) {
      return null;
    }

    const update = {
      assetStatus,
      trackingMode: 'individual',
    };

    if (!item.bylineDeviceId && item.deviceId) {
      const deviceCode = String(item.deviceId).trim().toUpperCase();
      const taken = await InventoryItem.findOne({
        bylineDeviceId: deviceCode,
        _id: { $ne: item._id },
      })
        .select('_id')
        .lean();
      if (!taken) update.bylineDeviceId = deviceCode;
    }

    // updateOne avoids full-document save collisions on legacy unique serial indexes
    await InventoryItem.updateOne({ _id: itemId }, { $set: update });
    return { ...item, ...update };
  }

  /**
   * Update inventory quantity when allocation is created
   */
  async onAllocationCreated(allocation) {
    try {
      if (allocation.itemType === 'inventory') {
        const marked = await this.markSerializedStatus(allocation.item, 'Allocated');
        if (!marked) {
          await this.decreaseInventoryQuantity(
            InventoryItem,
            allocation.item,
            allocation.quantity
          );
        }
      } else if (allocation.itemType === 'hr-inventory') {
        await this.decreaseHRInventoryQuantity(
          allocation.item,
          allocation.quantity
        );
      }
      
      return true;
    } catch (error) {
      console.error('Error syncing allocation creation:', error);
      throw error;
    }
  }

  /**
   * Update inventory quantity when allocation is returned
   */
  async onAllocationReturned(allocation) {
    try {
      if (allocation.itemType === 'inventory') {
        const marked = await this.markSerializedStatus(allocation.item, 'Available');
        if (!marked) {
          await this.increaseInventoryQuantity(
            InventoryItem,
            allocation.item,
            allocation.quantity
          );
        }
      } else if (allocation.itemType === 'hr-inventory') {
        await this.increaseHRInventoryQuantity(
          allocation.item,
          allocation.quantity
        );
      }
      
      return true;
    } catch (error) {
      console.error('Error syncing allocation return:', error);
      throw error;
    }
  }

  /**
   * Decrease inventory item quantity
   */
  async decreaseInventoryQuantity(Model, itemId, quantity) {
    const item = await Model.findById(itemId);
    
    if (!item) {
      throw new Error('Inventory item not found');
    }
    
    if (item.quantity < quantity) {
      throw new Error('Insufficient inventory quantity');
    }
    
    item.quantity -= quantity;
    await item.save();
    
    return item;
  }

  /**
   * Increase inventory item quantity
   */
  async increaseInventoryQuantity(Model, itemId, quantity) {
    const item = await Model.findById(itemId);
    
    if (!item) {
      throw new Error('Inventory item not found');
    }
    
    item.quantity += quantity;
    await item.save();
    
    return item;
  }

  /**
   * Decrease HR inventory quantity and update assigned quantity
   */
  async decreaseHRInventoryQuantity(itemId, quantity) {
    const item = await HRInventoryItem.findById(itemId);
    
    if (!item) {
      throw new Error('HR inventory item not found');
    }
    
    const availableQty = item.quantity - (item.assignedQuantity || 0);
    
    if (availableQty < quantity) {
      throw new Error('Insufficient available quantity');
    }
    
    item.assignedQuantity = (item.assignedQuantity || 0) + quantity;
    await item.save(); // Pre-save hook will update availableQuantity and status
    
    return item;
  }

  /**
   * Increase HR inventory quantity and update assigned quantity
   */
  async increaseHRInventoryQuantity(itemId, quantity) {
    const item = await HRInventoryItem.findById(itemId);
    
    if (!item) {
      throw new Error('HR inventory item not found');
    }
    
    item.assignedQuantity = Math.max(0, (item.assignedQuantity || 0) - quantity);
    await item.save(); // Pre-save hook will update availableQuantity and status
    
    return item;
  }

  /**
   * Sync all allocations for an inventory item (reconciliation)
   */
  async reconcileInventoryItem(itemType, itemId) {
    try {
      // Count active allocations
      const activeAllocations = await Allocation.find({
        itemType,
        item: itemId,
        status: { $in: ['active', 'overdue'] },
      });
      
      const totalAllocated = activeAllocations.reduce(
        (sum, alloc) => sum + (alloc.quantity || 1),
        0
      );
      
      // Update inventory based on type
      if (itemType === 'hr-inventory') {
        const item = await HRInventoryItem.findById(itemId);
        if (item) {
          item.assignedQuantity = totalAllocated;
          await item.save();
        }
      } else if (itemType === 'inventory') {
        // For regular inventory, we track total quantity, not assigned
        // This is informational only
        return { totalAllocated };
      }
      
      return { totalAllocated };
    } catch (error) {
      console.error('Error reconciling inventory:', error);
      throw error;
    }
  }

  /**
   * Check inventory availability before allocation
   */
  async checkAvailability(itemType, itemId, requestedQuantity) {
    try {
      let available = 0;
      
      if (itemType === 'inventory') {
        const item = await InventoryItem.findById(itemId);
        available = item ? item.quantity : 0;
      } else if (itemType === 'hr-inventory') {
        const item = await HRInventoryItem.findById(itemId);
        available = item ? item.availableQuantity : 0;
      } else {
        // Assets and systems are single-unit items
        return true;
      }
      
      return available >= requestedQuantity;
    } catch (error) {
      console.error('Error checking availability:', error);
      return false;
    }
  }

  /**
   * Get inventory allocation summary
   */
  async getAllocationSummary(itemType, itemId) {
    try {
      const allocations = await Allocation.find({
        itemType,
        item: itemId,
      }).populate('allocatedTo', 'name email');
      
      const active = allocations.filter((a) => a.status === 'active');
      const overdue = allocations.filter((a) => a.status === 'overdue');
      const returned = allocations.filter((a) => a.status === 'returned');
      
      const totalAllocated = active.reduce((sum, a) => sum + (a.quantity || 1), 0);
      const overdueCount = overdue.reduce((sum, a) => sum + (a.quantity || 1), 0);
      
      return {
        totalAllocations: allocations.length,
        activeAllocations: active.length,
        overdueAllocations: overdue.length,
        returnedAllocations: returned.length,
        totalAllocated,
        overdueCount,
        allocations: active,
      };
    } catch (error) {
      console.error('Error getting allocation summary:', error);
      throw error;
    }
  }
}

module.exports = new InventoryAllocationSync();
