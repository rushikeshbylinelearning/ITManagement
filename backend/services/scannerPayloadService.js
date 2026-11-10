const Asset = require('../models/Asset');
const ITSystem = require('../models/ITSystem');
const { parseWorkstationScan } = require('./workstationHelpers');

/**
 * Scanner payload resolution service
 * Resolves QR codes and lookup queries to asset/system data
 */

class ScannerPayloadService {
  /**
   * Resolve QR code or manual query to entity
   * Supports: asset IDs, system IDs, serial numbers, QR URLs
   */
  async resolve(query) {
    try {
      if (!query || typeof query !== 'string') {
        return { success: false, error: 'Invalid query' };
      }
      
      const cleanQuery = query.trim().toUpperCase();
      
      // Try to extract ID from QR URL format
      let extractedId = this.extractIdFromQRUrl(query) || parseWorkstationScan(query);
      if (extractedId) {
        const result = await this.findByIdAndType(extractedId.id, extractedId.type);
        if (result) return result;
      }
      
      // Try direct asset lookup
      const asset = await this.findAsset(cleanQuery);
      if (asset) {
        return {
          success: true,
          type: 'asset',
          data: asset,
        };
      }
      
      // Try direct system lookup
      const system = await this.findSystem(cleanQuery);
      if (system) {
        return {
          success: true,
          type: 'system',
          data: system,
        };
      }
      
      // Not found
      return {
        success: false,
        error: 'No matching asset or system found',
        query: cleanQuery,
      };
    } catch (error) {
      console.error('Error resolving scanner query:', error);
      return {
        success: false,
        error: 'Internal server error',
      };
    }
  }

  /**
   * Extract ID and type from QR URL
   * Format: https://domain/scanner?id=XXX&type=asset|system
   */
  extractIdFromQRUrl(query) {
    try {
      const url = new URL(query);
      const id = url.searchParams.get('id');
      const type = url.searchParams.get('type');
      
      if (id && type) {
        return { id: id.toUpperCase(), type };
      }
    } catch (error) {
      // Not a valid URL, ignore
    }
    
    return null;
  }

  /**
   * Find entity by ID and type
   */
  async findByIdAndType(id, type) {
    try {
      if (type === 'asset') {
        const asset = await this.findAsset(id);
        if (asset) {
          return { success: true, type: 'asset', data: asset };
        }
      } else if (type === 'system' || type === 'workstation') {
        const system = await this.findSystem(id);
        if (system) {
          return {
            success: true,
            type: type === 'workstation' ? 'workstation' : 'system',
            data: system,
          };
        }
      }
      
      return null;
    } catch (error) {
      console.error('Error finding by ID and type:', error);
      return null;
    }
  }

  /**
   * Find asset by various identifiers
   */
  async findAsset(query) {
    try {
      // Try exact match on asset ID
      let asset = await Asset.findOne({ assetId: query })
        .populate('assignedTo', 'name email department phone employeeId')
        .populate({
          path: 'system',
          select: 'systemId name type status condition manufacturer model serialNumber hostname ipAddress macAddress specifications location assignedTo sourceDetails components',
          populate: [
            {
              path: 'assignedTo',
              select: 'name email department phone employeeId',
            },
            { path: 'components.asset' },
          ],
        })
        .lean();
      
      if (asset) return asset;
      
      // Try serial number
      asset = await Asset.findOne({ serialNumber: query })
        .populate('assignedTo', 'name email department phone employeeId')
        .populate({
          path: 'system',
          select: 'systemId name type status condition manufacturer model serialNumber hostname ipAddress macAddress specifications location assignedTo sourceDetails components',
          populate: [
            {
              path: 'assignedTo',
              select: 'name email department phone employeeId',
            },
            { path: 'components.asset' },
          ],
        })
        .lean();
      
      if (asset) return asset;
      
      // Try QR code data
      asset = await Asset.findOne({ qrCodeData: { $regex: query, $options: 'i' } })
        .populate('assignedTo', 'name email department phone employeeId')
        .populate({
          path: 'system',
          select: 'systemId name type status condition manufacturer model serialNumber hostname ipAddress macAddress specifications location assignedTo sourceDetails components',
          populate: [
            {
              path: 'assignedTo',
              select: 'name email department phone employeeId',
            },
            { path: 'components.asset' },
          ],
        })
        .lean();
      
      return asset;
    } catch (error) {
      console.error('Error finding asset:', error);
      return null;
    }
  }

  /**
   * Find system by various identifiers
   */
  async findSystem(query) {
    try {
      // Try exact match on system ID
      let system = await ITSystem.findOne({
        $or: [{ systemId: query }, { workstationId: query }],
      })
        .populate('assignedTo', 'name email department phone employeeId')
        .populate('components.asset')
        .populate('accessories.inventoryItem', 'name itemCode')
        .lean();
      
      if (system) return system;
      
      // Try hostname
      system = await ITSystem.findOne({ hostname: query })
        .populate('assignedTo', 'name email department phone employeeId')
        .populate('components.asset')
        .lean();
      
      if (system) return system;
      
      // Try IP address
      system = await ITSystem.findOne({ ipAddress: query })
        .populate('assignedTo', 'name email department phone employeeId')
        .populate('components.asset')
        .lean();
      
      if (system) return system;
      
      // Try QR code data
      system = await ITSystem.findOne({ qrCodeData: { $regex: query, $options: 'i' } })
        .populate('assignedTo', 'name email department phone employeeId')
        .populate('components.asset')
        .lean();
      
      return system;
    } catch (error) {
      console.error('Error finding system:', error);
      return null;
    }
  }

  /**
   * Get system by ID with full details
   */
  async getSystemById(systemId) {
    try {
      const upper = String(systemId || '').toUpperCase();
      const system = await ITSystem.findOne({
        $or: [{ systemId: upper }, { workstationId: upper }],
      })
        .populate('assignedTo', 'name email department phone employeeId')
        .populate('components.asset')
        .populate('accessories.inventoryItem', 'name itemCode')
        .populate('createdBy', 'name')
        .lean();
      
      if (!system) {
        return { success: false, error: 'System not found' };
      }
      
      return {
        success: true,
        type: 'system',
        data: system,
      };
    } catch (error) {
      console.error('Error getting system by ID:', error);
      return {
        success: false,
        error: 'Internal server error',
      };
    }
  }

  /**
   * Format response for scanner app
   */
  formatForScanner(result) {
    if (!result.success) {
      return result;
    }
    
    const { type, data } = result;

    const formatUser = (user) => user ? {
      name: user.name,
      employeeId: user.employeeId,
      email: user.email,
      phone: user.phone,
      department: user.department,
    } : null;

    const formatSystem = (system) => {
      if (!system) return null;

      const sourceDetails = system.sourceDetails instanceof Map
        ? Object.fromEntries(system.sourceDetails)
        : (system.sourceDetails || {});
      const normalizedSource = Object.fromEntries(
        Object.entries(sourceDetails).map(([key, value]) => [
          key.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(),
          value,
        ])
      );
      const sourceValue = (...keys) => {
        for (const key of keys) {
          const value = normalizedSource[key];
          if (value !== undefined && value !== null && String(value).trim()) {
            return String(value).trim();
          }
        }
        return undefined;
      };

      const importedComponents = [
        {
          componentType: 'CPU / Processor',
          name: sourceValue('processor', 'cpu', 'cpu make'),
          model: sourceValue('cpu model', 'processor model'),
          serialNumber: sourceValue('cpu serial no', 'cpu serial number'),
        },
        {
          componentType: 'Monitor',
          name: sourceValue('monitor make', 'monitor brand'),
          model: sourceValue('monitor model', 'monitor type'),
          serialNumber: sourceValue('monitor serial no', 'monitor serial number'),
        },
        {
          componentType: 'Keyboard',
          name: sourceValue('keyboard make', 'keyboard brand', 'kb make'),
          model: sourceValue('keyboard model', 'keyboard type', 'kb model'),
          serialNumber: sourceValue('keyboard serial no', 'keyboard serial number', 'kb serial no'),
        },
        {
          componentType: 'Mouse',
          name: sourceValue('mouse make', 'mouse brand'),
          model: sourceValue('mouse model', 'mouse type'),
          serialNumber: sourceValue('mouse serial no', 'mouse serial number'),
        },
        {
          componentType: 'UPS',
          name: sourceValue('ups make', 'ups brand'),
          model: sourceValue('ups model', 'ups type'),
          serialNumber: sourceValue('ups serial no', 'ups serial number'),
        },
        {
          componentType: 'Headset / Headphones',
          name: sourceValue('headphone make', 'headphones make', 'headset make'),
          model: sourceValue('headphone model', 'headphones model', 'headset model'),
          serialNumber: sourceValue(
            'headphone serial no',
            'headphones serial no',
            'headset serial no'
          ),
        },
      ].filter((component) => component.name || component.model || component.serialNumber);

      const linkedComponents = (system.components || [])
        .filter((component) => !component.status || component.status === 'active')
        .map((component) => ({
        componentType:
          component.componentType ||
          component.asset?.category ||
          component.asset?.type ||
          'Component',
        assetId: component.asset?.assetId,
        name: component.asset?.name,
        brand: component.asset?.brand,
        model: component.asset?.model,
        serialNumber: component.asset?.serialNumber,
        status: component.asset?.status || component.status,
        condition: component.asset?.condition || component.condition,
      }));
      const accessories = (system.accessories || [])
        .filter((item) => !item.status || item.status === 'active')
        .map((item) => ({
          accessoryType: item.accessoryType,
          quantity: item.quantity,
          condition: item.condition,
          status: item.status,
        }));
      const components = [...linkedComponents, ...importedComponents];

      return {
        systemId: system.systemId,
        workstationId: system.workstationId,
        name: system.name,
        type: system.type,
        status: system.status,
        condition: system.condition,
        manufacturer: system.manufacturer,
        model: system.model,
        serialNumber: system.serialNumber,
        hostname: system.hostname,
        ipAddress: system.ipAddress,
        macAddress: system.macAddress,
        location: system.location,
        specifications: system.specifications,
        componentCount: components.length,
        components,
        accessories,
      };
    };

    const system = type === 'system' ? data : data.system;
    const assignedUser = data.assignedTo || system?.assignedTo;

    return {
      success: true,
      type,
      data: {
        scannedId:
          type === 'asset'
            ? data.assetId
            : data.workstationId || data.systemId,
        user: formatUser(assignedUser),
        system: formatSystem(system),
        asset: type === 'asset' ? {
          assetId: data.assetId,
          name: data.name,
          category: data.category,
          type: data.type,
          brand: data.brand,
          model: data.model,
          serialNumber: data.serialNumber,
          status: data.status,
          condition: data.condition,
          location: data.location,
        } : null,
      },
    };
  }
}

module.exports = new ScannerPayloadService();
