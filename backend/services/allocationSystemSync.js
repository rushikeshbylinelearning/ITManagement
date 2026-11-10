const Asset = require('../models/Asset');
const ITSystem = require('../models/ITSystem');
const SystemAllocationHistory = require('../models/SystemAllocationHistory');
const SystemAuditEvent = require('../models/SystemAuditEvent');

/**
 * System and Asset allocation synchronization service
 * Tracks allocation history and keeps system/asset status in sync
 */

class AllocationSystemSync {
  /**
   * Assign asset to user and update status
   */
  async assignAsset(assetId, userId, performedBy, notes = '') {
    try {
      const asset = await Asset.findById(assetId);
      
      if (!asset) {
        throw new Error('Asset not found');
      }
      
      if (asset.status === 'assigned') {
        throw new Error('Asset is already assigned');
      }
      
      const previousUser = asset.assignedTo;
      
      // Update asset
      asset.assignedTo = userId;
      asset.assignedDate = new Date();
      asset.status = 'assigned';
      await asset.save();
      
      return asset;
    } catch (error) {
      console.error('Error assigning asset:', error);
      throw error;
    }
  }

  /**
   * Unassign asset from user
   */
  async unassignAsset(assetId, performedBy, notes = '') {
    try {
      const asset = await Asset.findById(assetId);
      
      if (!asset) {
        throw new Error('Asset not found');
      }
      
      const previousUser = asset.assignedTo;
      
      // Update asset
      asset.assignedTo = null;
      asset.assignedDate = null;
      asset.status = 'available';
      await asset.save();
      
      return asset;
    } catch (error) {
      console.error('Error unassigning asset:', error);
      throw error;
    }
  }

  /**
   * Assign system to user with full history tracking
   */
  async assignSystem(systemId, userId, performedBy, reason = '', notes = '') {
    try {
      const system = await ITSystem.findById(systemId);
      
      if (!system) {
        throw new Error('System not found');
      }
      
      const previousUser = system.assignedTo;
      const previousStatus = system.status;
      
      // Update system
      system.assignedTo = userId;
      system.assignedDate = new Date();
      system.status = 'active';
      await system.save();
      
      // Log allocation history
      await SystemAllocationHistory.create({
        system: systemId,
        systemId: system.systemId,
        action: previousUser ? 'transferred' : 'assigned',
        fromUser: previousUser,
        toUser: userId,
        fromStatus: previousStatus,
        toStatus: 'active',
        reason,
        notes,
        performedBy,
      });
      
      // Log audit event
      await SystemAuditEvent.create({
        system: systemId,
        systemId: system.systemId,
        eventType: 'assigned',
        description: `System assigned to user`,
        changes: new Map([
          ['assignedTo', userId],
          ['status', 'active'],
        ]),
        previousValues: new Map([
          ['assignedTo', previousUser],
          ['status', previousStatus],
        ]),
        performedBy,
      });
      
      return system;
    } catch (error) {
      console.error('Error assigning system:', error);
      throw error;
    }
  }

  /**
   * Unassign system from user
   */
  async unassignSystem(systemId, performedBy, reason = '', notes = '') {
    try {
      const system = await ITSystem.findById(systemId);
      
      if (!system) {
        throw new Error('System not found');
      }
      
      const previousUser = system.assignedTo;
      const previousStatus = system.status;
      
      // Update system
      system.assignedTo = null;
      system.assignedDate = null;
      system.status = 'inactive';
      await system.save();
      
      // Log allocation history
      await SystemAllocationHistory.create({
        system: systemId,
        systemId: system.systemId,
        action: 'unassigned',
        fromUser: previousUser,
        toUser: null,
        fromStatus: previousStatus,
        toStatus: 'inactive',
        reason,
        notes,
        performedBy,
      });
      
      // Log audit event
      await SystemAuditEvent.create({
        system: systemId,
        systemId: system.systemId,
        eventType: 'unassigned',
        description: `System unassigned from user`,
        changes: new Map([
          ['assignedTo', null],
          ['status', 'inactive'],
        ]),
        previousValues: new Map([
          ['assignedTo', previousUser],
          ['status', previousStatus],
        ]),
        performedBy,
      });
      
      return system;
    } catch (error) {
      console.error('Error unassigning system:', error);
      throw error;
    }
  }

  /**
   * Transfer system from one user to another
   */
  async transferSystem(systemId, fromUserId, toUserId, performedBy, reason = '', notes = '') {
    try {
      const system = await ITSystem.findById(systemId);
      
      if (!system) {
        throw new Error('System not found');
      }
      
      if (system.assignedTo?.toString() !== fromUserId.toString()) {
        throw new Error('System is not assigned to the specified user');
      }
      
      const previousStatus = system.status;
      
      // Update system
      system.assignedTo = toUserId;
      system.assignedDate = new Date();
      await system.save();
      
      // Log allocation history
      await SystemAllocationHistory.create({
        system: systemId,
        systemId: system.systemId,
        action: 'transferred',
        fromUser: fromUserId,
        toUser: toUserId,
        fromStatus: previousStatus,
        toStatus: system.status,
        reason,
        notes,
        performedBy,
      });
      
      // Log audit event
      await SystemAuditEvent.create({
        system: systemId,
        systemId: system.systemId,
        eventType: 'assigned',
        description: `System transferred from one user to another`,
        changes: new Map([['assignedTo', toUserId]]),
        previousValues: new Map([['assignedTo', fromUserId]]),
        performedBy,
      });
      
      return system;
    } catch (error) {
      console.error('Error transferring system:', error);
      throw error;
    }
  }

  /**
   * Update system status with history tracking
   */
  async updateSystemStatus(systemId, newStatus, performedBy, notes = '') {
    try {
      const system = await ITSystem.findById(systemId);
      
      if (!system) {
        throw new Error('System not found');
      }
      
      const previousStatus = system.status;
      
      if (previousStatus === newStatus) {
        return system; // No change needed
      }
      
      system.status = newStatus;
      await system.save();
      
      // Log allocation history
      await SystemAllocationHistory.create({
        system: systemId,
        systemId: system.systemId,
        action: 'status-changed',
        fromStatus: previousStatus,
        toStatus: newStatus,
        notes,
        performedBy,
      });
      
      // Log audit event
      await SystemAuditEvent.create({
        system: systemId,
        systemId: system.systemId,
        eventType: 'status-changed',
        description: `System status changed from ${previousStatus} to ${newStatus}`,
        changes: new Map([['status', newStatus]]),
        previousValues: new Map([['status', previousStatus]]),
        performedBy,
      });
      
      return system;
    } catch (error) {
      console.error('Error updating system status:', error);
      throw error;
    }
  }

  /**
   * Add component to system
   */
  async addComponentToSystem(systemId, assetId, componentType, performedBy) {
    try {
      const system = await ITSystem.findById(systemId);
      const asset = await Asset.findById(assetId);
      
      if (!system) throw new Error('System not found');
      if (!asset) throw new Error('Asset not found');
      
      // Add component to system
      system.components.push({
        asset: assetId,
        componentType,
        addedDate: new Date(),
      });
      await system.save();
      
      // Link asset to system
      asset.system = systemId;
      await asset.save();
      
      // Log history
      await SystemAllocationHistory.create({
        system: systemId,
        systemId: system.systemId,
        action: 'component-added',
        component: assetId,
        componentType,
        performedBy,
      });
      
      // Log audit
      await SystemAuditEvent.create({
        system: systemId,
        systemId: system.systemId,
        eventType: 'component-added',
        description: `Component ${asset.assetId} added to system`,
        performedBy,
      });
      
      return system;
    } catch (error) {
      console.error('Error adding component to system:', error);
      throw error;
    }
  }

  /**
   * Remove component from system
   */
  async removeComponentFromSystem(systemId, assetId, performedBy) {
    try {
      const system = await ITSystem.findById(systemId);
      const asset = await Asset.findById(assetId);
      
      if (!system) throw new Error('System not found');
      
      // Find and remove component
      const componentIndex = system.components.findIndex(
        (c) => c.asset.toString() === assetId.toString()
      );
      
      if (componentIndex === -1) {
        throw new Error('Component not found in system');
      }
      
      const component = system.components[componentIndex];
      system.components.splice(componentIndex, 1);
      await system.save();
      
      // Unlink asset from system
      if (asset) {
        asset.system = null;
        await asset.save();
      }
      
      // Log history
      await SystemAllocationHistory.create({
        system: systemId,
        systemId: system.systemId,
        action: 'component-removed',
        component: assetId,
        componentType: component.componentType,
        performedBy,
      });
      
      // Log audit
      await SystemAuditEvent.create({
        system: systemId,
        systemId: system.systemId,
        eventType: 'component-removed',
        description: `Component removed from system`,
        performedBy,
      });
      
      return system;
    } catch (error) {
      console.error('Error removing component from system:', error);
      throw error;
    }
  }
}

module.exports = new AllocationSystemSync();
