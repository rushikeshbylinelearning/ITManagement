const Allocation = require('../models/Allocation');
const ITSystem = require('../models/ITSystem');
const InventoryItem = require('../models/InventoryItem');
const User = require('../models/User');

/**
 * Daily status and metrics service
 * Provides daily rollup and status updates
 */

class DailyStatusService {
  /**
   * Check and update overdue allocations
   */
  async updateOverdueAllocations() {
    try {
      const now = new Date();
      
      const result = await Allocation.updateMany(
        {
          status: 'active',
          expectedReturnDate: { $lt: now },
        },
        {
          $set: { status: 'overdue' },
        }
      );
      
      console.log(`Updated ${result.modifiedCount} overdue allocations`);
      return result.modifiedCount;
    } catch (error) {
      console.error('Error updating overdue allocations:', error);
      throw error;
    }
  }

  /**
   * Get dashboard statistics
   */
  async getDashboardStats(userId) {
    try {
      const allocationFilter = userId ? { allocatedTo: userId } : {};
      const systemFilter = userId ? { assignedTo: userId } : {};

      const [allocations, systems, inventory, recentAllocations, users] = await Promise.all([
        this.getAllocationStats(allocationFilter),
        this.getSystemStats(systemFilter),
        this.getInventoryStats(),
        Allocation.find(allocationFilter)
          .sort({ createdAt: -1 })
          .limit(6)
          .populate('item')
          .populate('allocatedTo', 'name email referenceCode')
          .lean(),
        userId ? Promise.resolve(null) : this.getAccountStats(),
      ]);
      
      return {
        allocations,
        systems,
        inventory,
        recentAllocations,
        ...(users ? { users } : {}),
        timestamp: new Date(),
      };
    } catch (error) {
      console.error('Error getting dashboard stats:', error);
      throw error;
    }
  }

  /**
   * Get system statistics
   */
  async getSystemStats(filter = {}) {
    try {
      const [total, active] = await Promise.all([
        ITSystem.countDocuments(filter),
        ITSystem.countDocuments({ ...filter, status: 'active' }),
      ]);

      return { total, active };
    } catch (error) {
      console.error('Error getting system stats:', error);
      throw error;
    }
  }

  /**
   * Get allocation statistics
   */
  async getAllocationStats(filter = {}) {
    try {
      const [total, active, overdue, returned, pending] = await Promise.all([
        Allocation.countDocuments(filter),
        Allocation.countDocuments({ ...filter, status: 'active' }),
        Allocation.countDocuments({ ...filter, status: 'overdue' }),
        Allocation.countDocuments({ ...filter, status: 'returned' }),
        Allocation.countDocuments({ ...filter, approvalStatus: 'pending' }),
      ]);
      
      return {
        total,
        active,
        overdue,
        returned,
        pending,
      };
    } catch (error) {
      console.error('Error getting allocation stats:', error);
      throw error;
    }
  }

  /**
   * Get inventory statistics including device type breakdown
   */
  async getInventoryStats() {
    try {
      // Get individual items breakdown by deviceType (fallback to category if deviceType is empty)
      const individualBreakdown = await InventoryItem.aggregate([
        {
          $match: {
            trackingMode: 'individual',
            isRetired: false,
            isActive: true,
          },
        },
        {
          $group: {
            _id: {
              $cond: {
                if: { $and: [{ $ne: ['$deviceType', null] }, { $ne: ['$deviceType', ''] }] },
                then: '$deviceType',
                else: '$category',
              },
            },
            count: { $sum: 1 },
          },
        },
      ]);

      // Get bulk items breakdown by category (sum quantities)
      const bulkBreakdown = await InventoryItem.aggregate([
        {
          $match: {
            trackingMode: 'bulk',
            isActive: true,
            status: { $ne: 'discontinued' },
            isRetired: false,
          },
        },
        {
          $group: {
            _id: '$category',
            count: { $sum: '$quantity' },
          },
        },
      ]);

      // Get total and low stock counts
      const [total, lowStock] = await Promise.all([
        InventoryItem.countDocuments(),
        InventoryItem.countDocuments({
          trackingMode: 'bulk',
          $or: [
            { status: 'low-stock' },
            { $expr: { $lte: ['$quantity', '$minStockLevel'] } },
          ],
        }),
      ]);

      // Merge both breakdowns into a single object with lowercase keys
      const breakdown = {};
      
      individualBreakdown.forEach((item) => {
        if (item._id) {
          const key = item._id.toLowerCase();
          breakdown[key] = (breakdown[key] || 0) + item.count;
        }
      });

      bulkBreakdown.forEach((item) => {
        if (item._id) {
          const key = item._id.toLowerCase();
          breakdown[key] = (breakdown[key] || 0) + item.count;
        }
      });

      return {
        total,
        lowStock,
        breakdown,
      };
    } catch (error) {
      console.error('Error getting inventory stats:', error);
      throw error;
    }
  }



  /**
   * Active and total account counts for the staff dashboard.
   */
  async getAccountStats() {
    try {
      const [total, active] = await Promise.all([
        User.countDocuments(),
        User.countDocuments({ isActive: true }),
      ]);

      return { total, active };
    } catch (error) {
      console.error('Error getting account stats:', error);
      throw error;
    }
  }

  /**
   * Get user-specific daily stats
   */
  async getUserDailyStats(userId) {
    try {
      const myAllocations = await Allocation.countDocuments({
        allocatedTo: userId,
        status: { $in: ['active', 'overdue'] },
      });
      
      return {
        allocations: myAllocations,
      };
    } catch (error) {
      console.error('Error getting user daily stats:', error);
      throw error;
    }
  }

  /**
   * Get weekly trend data
   */
  async getWeeklyTrends(userId) {
    try {
      // Weekly trends removed - tickets feature removed
      return {};
    } catch (error) {
      console.error('Error getting weekly trends:', error);
      throw error;
    }
  }
}

module.exports = new DailyStatusService();
