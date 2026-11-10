const SystemCounter = require('../models/SystemCounter');

/**
 * System ID generation service
 * Generates unique, sequential system IDs with format: SYS-YYYYMMDD-NNNN
 */

class SystemIdService {
  /**
   * Generate next system ID
   * Format: SYS-YYYYMMDD-NNNN (e.g., SYS-20260915-0001)
   */
  async generateSystemId() {
    try {
      // Get current date for ID prefix
      const date = new Date();
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      const datePrefix = `${year}${month}${day}`;
      
      // Counter ID includes the date so it resets daily
      const counterId = `system-${datePrefix}`;
      
      // Find and increment counter atomically
      const counter = await SystemCounter.findByIdAndUpdate(
        counterId,
        { $inc: { sequence: 1 } },
        { new: true, upsert: true, setDefaultsOnInsert: true }
      );
      
      // Format: SYS-YYYYMMDD-NNNN
      const sequence = String(counter.sequence).padStart(4, '0');
      const systemId = `SYS-${datePrefix}-${sequence}`;
      
      return systemId;
    } catch (error) {
      console.error('Error generating system ID:', error);
      throw new Error('Failed to generate system ID');
    }
  }

  /**
   * Generate custom system ID with prefix
   */
  async generateCustomId(prefix = 'SYS', includeDate = true) {
    try {
      let counterId = prefix.toLowerCase();
      let idPrefix = prefix.toUpperCase();
      
      if (includeDate) {
        const date = new Date();
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        const dateStr = `${year}${month}${day}`;
        
        counterId = `${prefix.toLowerCase()}-${dateStr}`;
        idPrefix = `${idPrefix}-${dateStr}`;
      }
      
      const counter = await SystemCounter.findByIdAndUpdate(
        counterId,
        { $inc: { sequence: 1 } },
        { new: true, upsert: true, setDefaultsOnInsert: true }
      );
      
      const sequence = String(counter.sequence).padStart(4, '0');
      return `${idPrefix}-${sequence}`;
    } catch (error) {
      console.error('Error generating custom ID:', error);
      throw new Error('Failed to generate custom ID');
    }
  }

  /**
   * Validate system ID format
   */
  validateSystemId(systemId) {
    // Format: SYS-YYYYMMDD-NNNN
    const regex = /^SYS-\d{8}-\d{4}$/;
    return regex.test(systemId);
  }

  /**
   * Parse system ID to extract date and sequence
   */
  parseSystemId(systemId) {
    if (!this.validateSystemId(systemId)) {
      return null;
    }
    
    const parts = systemId.split('-');
    const dateStr = parts[1]; // YYYYMMDD
    const sequence = parseInt(parts[2], 10);
    
    const year = parseInt(dateStr.substring(0, 4), 10);
    const month = parseInt(dateStr.substring(4, 6), 10);
    const day = parseInt(dateStr.substring(6, 8), 10);
    
    return {
      date: new Date(year, month - 1, day),
      sequence,
      dateStr,
    };
  }

  /**
   * Get current counter value for today
   */
  async getCurrentCounter() {
    try {
      const date = new Date();
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      const datePrefix = `${year}${month}${day}`;
      const counterId = `system-${datePrefix}`;
      
      const counter = await SystemCounter.findById(counterId);
      return counter ? counter.sequence : 0;
    } catch (error) {
      console.error('Error getting current counter:', error);
      return 0;
    }
  }

  /**
   * Reset counter (admin function, use with caution)
   */
  async resetCounter(counterId) {
    try {
      await SystemCounter.findByIdAndUpdate(
        counterId,
        { sequence: 0 },
        { upsert: true }
      );
      return true;
    } catch (error) {
      console.error('Error resetting counter:', error);
      throw new Error('Failed to reset counter');
    }
  }
}

module.exports = new SystemIdService();
