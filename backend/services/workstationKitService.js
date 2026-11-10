const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const Asset = require('../models/Asset');
const Allocation = require('../models/Allocation');
const AssetTransaction = require('../models/AssetTransaction');
const InventoryItem = require('../models/InventoryItem');
const ITSystem = require('../models/ITSystem');
const SoftwareInstallation = require('../models/SoftwareInstallation');
const SystemAllocationHistory = require('../models/SystemAllocationHistory');
const User = require('../models/User');
const qrCodeService = require('./qrCodeService');
const workstationIdService = require('./workstationIdService');
const {
  assertAccessoryType,
  assertPositiveQuantity,
  inferHardwareRole,
  sanitizeSoftware,
} = require('./workstationHelpers');
const { ACCESSORY_TYPES } = require('../utils/workstationConstants');
const { AppError } = require('../utils/errorHandler');

const ACTIVE_ALLOCATION = { $in: ['active', 'overdue', 'partial-return'] };
const BLOCKING_ASSET_STATUSES = ['assigned', 'retired', 'lost'];

const populateKit = (query) =>
  query
    .populate('assignedTo', 'name email referenceCode employeeId department phone role')
    .populate('components.asset')
    .populate('accessories.inventoryItem', 'itemCode name category quantity status brand model')
    .populate('createdBy', 'name');

const findKit = async (id) => {
  if (!id) return null;
  if (mongoose.Types.ObjectId.isValid(id) && String(id).length === 24) {
    const byId = await populateKit(ITSystem.findById(id));
    if (byId) return byId;
  }
  const upper = String(id).toUpperCase();
  return populateKit(
    ITSystem.findOne({
      $or: [{ workstationId: upper }, { systemId: upper }],
    })
  );
};

const logTransaction = async ({
  action,
  kit,
  asset,
  inventoryItem,
  allocation,
  componentId,
  previousValue,
  newValue,
  reason,
  notes,
  performedBy,
}) => {
  await AssetTransaction.create({
    action,
    workstation: kit?._id,
    workstationId: kit?.workstationId || kit?.systemId,
    asset: asset?._id || asset,
    inventoryItem: inventoryItem?._id || inventoryItem,
    allocation: allocation?._id || allocation,
    componentId,
    previousValue,
    newValue,
    reason,
    notes,
    performedBy,
  });
};

const ensureMasterQr = async (kit) => {
  if (!kit.workstationId) {
    kit.workstationId = await workstationIdService.generateWorkstationId();
  }
  const expected = qrCodeService.workstationQrData(kit.workstationId);
  const missingFile = kit.qrCode
    ? !(await qrCodeService.qrCodeExists(kit.qrCode))
    : true;
  if (!kit.qrCode || missingFile || kit.qrCodeData !== expected) {
    if (kit.qrCode) {
      await qrCodeService.deleteQRCode(kit.qrCode);
    }
    const qrData = await qrCodeService.generateWorkstationQRCode(kit);
    kit.qrCode = qrData.qrCode;
    kit.qrCodeData = qrData.qrCodeData;
  }
  return kit;
};

const activeSerializedAssetIds = (kit) =>
  (kit.components || [])
    .filter((component) => component.status === 'active' && component.asset)
    .map((component) => String(component.asset._id || component.asset));

const assertAssetAvailableForKit = async (asset, kitId) => {
  if (!asset) throw new AppError('Asset not found', 404);
  if (BLOCKING_ASSET_STATUSES.includes(asset.status) && String(asset.system || '') !== String(kitId || '')) {
    throw new AppError(
      `Asset ${asset.assetId} is ${asset.status} and cannot be added to another kit`,
      409
    );
  }
  if (asset.system && String(asset.system) !== String(kitId || '')) {
    throw new AppError(
      `Asset ${asset.assetId} is already linked to another workstation kit`,
      409
    );
  }
};

class WorkstationKitService {
  accessoryTypes() {
    return ACCESSORY_TYPES;
  }

  async list({ query, page, limit, sort }) {
    const [workstations, total] = await Promise.all([
      populateKit(ITSystem.find(query).sort(sort).skip((page - 1) * limit).limit(limit)),
      ITSystem.countDocuments(query),
    ]);
    return { workstations, total };
  }

  async getById(id) {
    const kit = await findKit(id);
    if (!kit) throw new AppError('Workstation not found', 404);
    return kit;
  }

  async getDetails(id, { includeHistory = true } = {}) {
    const kit = await this.getById(id);
    const [software, history, transactions, allocations] = await Promise.all([
      SoftwareInstallation.find({
        $or: [{ workstation: kit._id }, { asset: { $in: activeSerializedAssetIds(kit) } }],
      })
        .populate('assignedTo', 'name referenceCode')
        .populate('asset', 'assetId name')
        .sort({ name: 1 }),
      includeHistory
        ? SystemAllocationHistory.find({ system: kit._id })
            .populate('fromUser', 'name referenceCode')
            .populate('toUser', 'name referenceCode')
            .populate('performedBy', 'name')
            .sort({ createdAt: -1 })
            .limit(50)
        : [],
      includeHistory
        ? AssetTransaction.find({ workstation: kit._id })
            .populate('performedBy', 'name')
            .populate('asset', 'assetId name')
            .sort({ createdAt: -1 })
            .limit(100)
        : [],
      Allocation.find({ item: kit._id, itemModel: 'ITSystem' })
        .populate('allocatedTo', 'name referenceCode employeeId role department')
        .populate('acknowledgedBy', 'name')
        .sort({ createdAt: -1 }),
    ]);

    return {
      workstation: kit,
      software: software.map((item) => sanitizeSoftware(item)),
      history,
      transactions,
      allocations,
    };
  }

  async create(payload, userId) {
    const workstationId = await workstationIdService.generateWorkstationId();
    const kit = new ITSystem({
      name: payload.name,
      description: payload.description,
      type: payload.type || 'workstation',
      status: payload.status || 'pending',
      condition: payload.condition || 'good',
      location: payload.location,
      department: payload.department,
      manufacturer: payload.manufacturer,
      model: payload.model,
      serialNumber: payload.serialNumber,
      specifications: payload.specifications || {},
      notes: payload.notes,
      workstationId,
      systemId: workstationId,
      createdBy: userId,
    });
    await ensureMasterQr(kit);
    await kit.save();

    await logTransaction({
      action: 'status-changed',
      kit,
      newValue: { status: kit.status, workstationId },
      reason: 'Workstation kit created',
      performedBy: userId,
    });

    return this.getById(kit._id);
  }

  async update(id, payload) {
    const kit = await this.getById(id);
    const allowed = [
      'name',
      'description',
      'status',
      'condition',
      'location',
      'department',
      'manufacturer',
      'model',
      'serialNumber',
      'specifications',
      'notes',
      'type',
    ];
    allowed.forEach((field) => {
      if (payload[field] !== undefined) kit[field] = payload[field];
    });
    await kit.save();
    return this.getById(kit._id);
  }

  async ensureQr(id) {
    const kit = await this.getById(id);
    await ensureMasterQr(kit);
    await kit.save();
    return kit;
  }

  async searchAssets({ search, excludeKitId }) {
    const query = {};
    if (search) {
      query.$or = [
        { assetId: { $regex: search, $options: 'i' } },
        { serialNumber: { $regex: search, $options: 'i' } },
        { name: { $regex: search, $options: 'i' } },
        { brand: { $regex: search, $options: 'i' } },
        { model: { $regex: search, $options: 'i' } },
        { category: { $regex: search, $options: 'i' } },
      ];
    }
    const assets = await Asset.find(query)
      .populate('system', 'systemId workstationId name')
      .populate('assignedTo', 'name referenceCode')
      .limit(25)
      .lean();

    return assets.map((asset) => ({
      ...asset,
      availableForKit:
        (!asset.system || String(asset.system._id) === String(excludeKitId || '')) &&
        !BLOCKING_ASSET_STATUSES.includes(asset.status),
    }));
  }

  async addComponent(kitId, { assetId, componentType, hardwareRole, condition, notes }, userId) {
    const kit = await this.getById(kitId);
    const asset = await Asset.findById(assetId);
    await assertAssetAvailableForKit(asset, kit._id);

    const already = (kit.components || []).some(
      (component) =>
        component.status === 'active' &&
        String(component.asset?._id || component.asset) === String(asset._id)
    );
    if (already) {
      throw new AppError('This asset is already an active component of the kit', 409);
    }

    const role =
      hardwareRole ||
      inferHardwareRole(componentType, asset.category, asset.name);

    kit.components.push({
      asset: asset._id,
      componentType: componentType || asset.category || asset.type || 'Component',
      hardwareRole: role,
      condition: condition || asset.condition || 'good',
      status: 'active',
      notes,
      addedDate: new Date(),
    });
    asset.system = kit._id;
    if (kit.assignedTo) {
      asset.assignedTo = kit.assignedTo;
      asset.assignedDate = kit.assignedDate || new Date();
      asset.status = 'assigned';
    }
    await asset.save();
    await kit.save();

    await SystemAllocationHistory.create({
      system: kit._id,
      systemId: kit.systemId,
      action: 'component-added',
      component: asset._id,
      componentType: componentType || asset.category,
      performedBy: userId,
      notes,
    });
    await logTransaction({
      action: 'component-added',
      kit,
      asset,
      newValue: { assetId: asset.assetId, componentType, hardwareRole: role },
      reason: notes,
      performedBy: userId,
    });

    return this.getDetails(kit._id);
  }

  async addAccessory(
    kitId,
    { accessoryType, inventoryItemId, quantity, condition, notes },
    userId
  ) {
    const kit = await this.getById(kitId);
    const qty = assertPositiveQuantity(quantity || 1);
    const type = assertAccessoryType(accessoryType);
    let inventoryItem = null;

    if (inventoryItemId) {
      inventoryItem = await InventoryItem.findById(inventoryItemId);
      if (!inventoryItem) throw new AppError('Inventory item not found', 404);
      if (inventoryItem.quantity < qty) {
        throw new AppError(
          `Insufficient stock for ${inventoryItem.name} (${inventoryItem.quantity} available)`,
          409
        );
      }
      inventoryItem.quantity -= qty;
      await inventoryItem.save();
    }

    const existing = (kit.accessories || []).find(
      (item) =>
        item.status === 'active' &&
        item.accessoryType === type &&
        String(item.inventoryItem || '') === String(inventoryItemId || '')
    );
    if (existing) {
      existing.quantity += qty;
    } else {
      kit.accessories.push({
        inventoryItem: inventoryItem?._id,
        accessoryType: type,
        quantity: qty,
        condition: condition || 'good',
        status: 'active',
        notes,
        addedDate: new Date(),
      });
    }
    await kit.save();
    await logTransaction({
      action: existing ? 'quantity-adjusted' : 'component-added',
      kit,
      inventoryItem,
      previousValue: existing ? { quantity: existing.quantity - qty } : null,
      newValue: { accessoryType: type, quantity: qty },
      notes,
      performedBy: userId,
    });
    return this.getDetails(kit._id);
  }

  async updateAccessoryQuantity(kitId, accessoryId, quantity, reason, userId) {
    const kit = await this.getById(kitId);
    const accessory = kit.accessories.id(accessoryId);
    if (!accessory) throw new AppError('Accessory not found', 404);
    const nextQty = assertPositiveQuantity(quantity);
    const delta = nextQty - accessory.quantity;
    if (accessory.inventoryItem && delta !== 0) {
      const item = await InventoryItem.findById(accessory.inventoryItem);
      if (!item) throw new AppError('Inventory item not found', 404);
      if (delta > 0 && item.quantity < delta) {
        throw new AppError('Insufficient stock for quantity increase', 409);
      }
      item.quantity -= delta;
      if (item.quantity < 0) throw new AppError('Stock cannot be negative', 409);
      await item.save();
    }
    const previous = accessory.quantity;
    accessory.quantity = nextQty;
    await kit.save();
    await logTransaction({
      action: 'quantity-adjusted',
      kit,
      inventoryItem: accessory.inventoryItem,
      componentId: String(accessory._id),
      previousValue: previous,
      newValue: nextQty,
      reason,
      performedBy: userId,
    });
    return this.getDetails(kit._id);
  }

  async markComponent(kitId, componentId, { status, condition, notes }, userId) {
    const kit = await this.getById(kitId);
    const component = kit.components.id(componentId);
    if (!component) throw new AppError('Component not found', 404);
    const previous = { status: component.status, condition: component.condition };
    if (status) component.status = status;
    if (condition) component.condition = condition;
    if (notes !== undefined) component.notes = notes;
    if (['returned', 'replaced'].includes(status)) {
      component.returnedDate = new Date();
      if (component.asset) {
        const asset = await Asset.findById(component.asset);
        if (asset) {
          asset.assignedTo = undefined;
          asset.assignedDate = undefined;
          asset.system = undefined;
          asset.status =
            status === 'replaced' ? 'available' : condition === 'damaged' ? 'damaged' : 'available';
          if (condition) asset.condition = condition === 'damaged' ? 'poor' : condition;
          await asset.save();
        }
      }
    }
    if (status === 'damaged' && component.asset) {
      await Asset.findByIdAndUpdate(component.asset, { status: 'damaged' });
    }
    if (status === 'under-repair' && component.asset) {
      await Asset.findByIdAndUpdate(component.asset, { status: 'maintenance' });
    }
    await kit.save();
    await logTransaction({
      action: status === 'replaced' ? 'replacement' : status === 'returned' ? 'partial-return' : 'condition-changed',
      kit,
      asset: component.asset,
      componentId: String(component._id),
      previousValue: previous,
      newValue: { status: component.status, condition: component.condition },
      notes,
      performedBy: userId,
    });
    return this.getDetails(kit._id);
  }

  async replaceComponent(kitId, componentId, { assetId, reason, notes }, userId) {
    await this.markComponent(
      kitId,
      componentId,
      { status: 'replaced', notes: notes || reason },
      userId
    );
    return this.addComponent(kitId, { assetId, notes: reason }, userId);
  }

  async returnAccessory(kitId, accessoryId, { quantity, condition, notes }, userId) {
    const kit = await this.getById(kitId);
    const accessory = kit.accessories.id(accessoryId);
    if (!accessory) throw new AppError('Accessory not found', 404);
    const qty = assertPositiveQuantity(quantity || accessory.quantity);
    if (qty > accessory.quantity) {
      throw new AppError('Cannot return more than the kit quantity', 400);
    }
    if (accessory.inventoryItem) {
      const item = await InventoryItem.findById(accessory.inventoryItem);
      if (item) {
        item.quantity += qty;
        await item.save();
      }
    }
    accessory.quantity -= qty;
    if (condition) accessory.condition = condition;
    if (accessory.quantity === 0) {
      accessory.status = condition === 'damaged' ? 'damaged' : 'returned';
      accessory.quantity = qty;
    }
    await kit.save();
    await logTransaction({
      action: 'partial-return',
      kit,
      inventoryItem: accessory.inventoryItem,
      componentId: String(accessory._id),
      newValue: { quantity: qty, condition: accessory.condition },
      notes,
      performedBy: userId,
    });
    return this.getDetails(kit._id);
  }

  buildChecklist(kit, software = []) {
    const hardware = (kit.components || [])
      .filter((component) => component.status === 'active')
      .map((component) => ({
        kind: 'component',
        label: component.componentType || component.asset?.name,
        expected: [
          component.asset?.assetId,
          component.asset?.brand,
          component.asset?.serialNumber,
        ]
          .filter(Boolean)
          .join(' · '),
        verified: false,
      }));
    const accessories = (kit.accessories || [])
      .filter((item) => item.status === 'active')
      .map((item) => ({
        kind: 'accessory',
        label: item.accessoryType,
        expected: `Qty ${item.quantity}`,
        verified: false,
      }));
    const apps = software.map((item) => ({
      kind: 'software',
      label: item.name,
      expected: [item.edition, item.version].filter(Boolean).join(' '),
      verified: false,
    }));
    return [...hardware, ...accessories, ...apps];
  }

  async allocate(kitId, { userId, allocationDate, notes, purpose, checklist, acknowledge }, actorId) {
    const kit = await this.getById(kitId);
    const employee = await User.findById(userId);
    if (!employee) throw new AppError('Employee not found', 404);

    const active = await Allocation.findOne({
      item: kit._id,
      itemModel: 'ITSystem',
      status: ACTIVE_ALLOCATION,
    });
    if (active || kit.assignedTo) {
      throw new AppError('Workstation is already allocated. Transfer or return it first.', 409);
    }

    const software = await SoftwareInstallation.find({ workstation: kit._id });
    const allocation = await Allocation.create({
      itemType: 'workstation',
      item: kit._id,
      itemModel: 'ITSystem',
      itemName: kit.name,
      itemCode: kit.workstationId || kit.systemId,
      allocatedTo: employee._id,
      allocatedToName: employee.name,
      allocationDate: allocationDate ? new Date(allocationDate) : new Date(),
      purpose: purpose || 'Workstation kit allocation',
      notes,
      status: 'active',
      createdBy: actorId,
      checklist: Array.isArray(checklist) && checklist.length ? checklist : this.buildChecklist(kit, software),
      acknowledgedAt: acknowledge ? new Date() : undefined,
      acknowledgedBy: acknowledge ? actorId : undefined,
    });

    kit.assignedTo = employee._id;
    kit.assignedDate = allocation.allocationDate;
    kit.status = 'active';
    await kit.save();

    const assetIds = activeSerializedAssetIds(kit);
    if (assetIds.length) {
      await Asset.updateMany(
        { _id: { $in: assetIds } },
        {
          $set: {
            assignedTo: employee._id,
            assignedDate: allocation.allocationDate,
            status: 'assigned',
          },
        }
      );
    }

    await SystemAllocationHistory.create({
      system: kit._id,
      systemId: kit.systemId,
      action: 'assigned',
      toUser: employee._id,
      toStatus: 'active',
      reason: purpose,
      notes,
      performedBy: actorId,
    });
    await logTransaction({
      action: 'allocated',
      kit,
      allocation,
      newValue: { employee: employee.referenceCode || employee.name },
      reason: purpose,
      notes,
      performedBy: actorId,
    });
    if (acknowledge) {
      await logTransaction({
        action: 'acknowledged',
        kit,
        allocation,
        performedBy: actorId,
      });
    }

    return this.getDetails(kit._id);
  }

  async transfer(kitId, { userId, reason, notes }, actorId) {
    const kit = await this.getById(kitId);
    const employee = await User.findById(userId);
    if (!employee) throw new AppError('Employee not found', 404);
    if (!kit.assignedTo) throw new AppError('Workstation is not currently allocated', 400);

    const current = await Allocation.findOne({
      item: kit._id,
      itemModel: 'ITSystem',
      status: ACTIVE_ALLOCATION,
    });
    if (current) {
      current.status = 'transferred';
      current.actualReturnDate = new Date();
      current.returnNotes = reason || 'Transferred to another employee';
      current.returnedBy = actorId;
      await current.save();
    }

    const fromUser = kit.assignedTo;
    kit.assignedTo = employee._id;
    kit.assignedDate = new Date();
    await kit.save();

    const software = await SoftwareInstallation.find({ workstation: kit._id });
    const allocation = await Allocation.create({
      itemType: 'workstation',
      item: kit._id,
      itemModel: 'ITSystem',
      itemName: kit.name,
      itemCode: kit.workstationId || kit.systemId,
      allocatedTo: employee._id,
      allocatedToName: employee.name,
      allocationDate: new Date(),
      purpose: reason || 'Workstation transfer',
      notes,
      status: 'active',
      createdBy: actorId,
      checklist: this.buildChecklist(kit, software),
    });

    await Asset.updateMany(
      { _id: { $in: activeSerializedAssetIds(kit) } },
      { $set: { assignedTo: employee._id, assignedDate: new Date(), status: 'assigned' } }
    );

    await SystemAllocationHistory.create({
      system: kit._id,
      systemId: kit.systemId,
      action: 'transferred',
      fromUser,
      toUser: employee._id,
      reason,
      notes,
      performedBy: actorId,
    });
    await logTransaction({
      action: 'transferred',
      kit,
      allocation,
      previousValue: { fromUser },
      newValue: { toUser: employee._id },
      reason,
      notes,
      performedBy: actorId,
    });
    return this.getDetails(kit._id);
  }

  async returnKit(kitId, { notes, condition, mode = 'full' }, actorId) {
    const kit = await this.getById(kitId);
    const current = await Allocation.findOne({
      item: kit._id,
      itemModel: 'ITSystem',
      status: ACTIVE_ALLOCATION,
    });
    if (!current) throw new AppError('No active allocation to return', 400);

    if (mode === 'full') {
      current.status = 'returned';
      current.actualReturnDate = new Date();
      current.returnNotes = notes;
      current.returnedBy = actorId;
      if (condition) current.condition.atReturn = condition;
      await current.save();

      const fromUser = kit.assignedTo;
      kit.assignedTo = undefined;
      kit.assignedDate = undefined;
      kit.status = 'inactive';
      await kit.save();

      await Asset.updateMany(
        { _id: { $in: activeSerializedAssetIds(kit) } },
        {
          $unset: { assignedTo: 1, assignedDate: 1 },
          $set: { status: 'available' },
        }
      );

      await SystemAllocationHistory.create({
        system: kit._id,
        systemId: kit.systemId,
        action: 'unassigned',
        fromUser,
        toStatus: 'inactive',
        notes,
        performedBy: actorId,
      });
      await logTransaction({
        action: 'returned',
        kit,
        allocation: current,
        notes,
        performedBy: actorId,
      });
    } else {
      current.status = 'partial-return';
      current.returnNotes = notes;
      await current.save();
      await logTransaction({
        action: 'partial-return',
        kit,
        allocation: current,
        notes,
        performedBy: actorId,
      });
    }

    return this.getDetails(kit._id);
  }

  async acknowledge(kitId, { notes }, actorId) {
    const allocation = await Allocation.findOne({
      item: (await this.getById(kitId))._id,
      itemModel: 'ITSystem',
      status: ACTIVE_ALLOCATION,
    });
    if (!allocation) throw new AppError('No active allocation to acknowledge', 400);
    allocation.acknowledgedAt = new Date();
    allocation.acknowledgedBy = actorId;
    allocation.acknowledgementNotes = notes;
    await allocation.save();
    const kit = await this.getById(kitId);
    await logTransaction({
      action: 'acknowledged',
      kit,
      allocation,
      notes,
      performedBy: actorId,
    });
    return this.getDetails(kit._id);
  }

  async associateSoftware(kitId, payload, userId) {
    const kit = await this.getById(kitId);
    const doc = {
      name: payload.name,
      edition: payload.edition,
      version: payload.version,
      licenceType: payload.licenceType || 'other',
      assignmentType: payload.assignmentType || 'device',
      workstation: kit._id,
      asset: payload.assetId,
      assignedTo: payload.assignmentType === 'user' ? payload.assignedTo || kit.assignedTo : undefined,
      installationStatus: payload.installationStatus || 'installed',
      expiryDate: payload.expiryDate,
      renewalDate: payload.renewalDate,
      notes: payload.notes,
      createdBy: userId,
    };

    if (payload.licenceKey) {
      const key = String(payload.licenceKey);
      doc.licenceKeyLast4 = key.slice(-4);
      doc.licenceKeyHash = await bcrypt.hash(key, 12);
    }

    const software = await SoftwareInstallation.create(doc);
    await logTransaction({
      action: 'software-associated',
      kit,
      asset: payload.assetId,
      newValue: { name: software.name, softwareId: software.softwareId },
      performedBy: userId,
    });
    return sanitizeSoftware(software);
  }

  async removeSoftware(kitId, softwareId, userId) {
    const kit = await this.getById(kitId);
    const software = await SoftwareInstallation.findOne({
      _id: softwareId,
      workstation: kit._id,
    });
    if (!software) throw new AppError('Software record not found', 404);
    await software.deleteOne();
    await logTransaction({
      action: 'software-removed',
      kit,
      previousValue: { name: software.name, softwareId: software.softwareId },
      performedBy: userId,
    });
    return this.getDetails(kit._id);
  }

  async accessoryStock() {
    const kits = await ITSystem.find({}, 'accessories workstationId systemId name').lean();
    const used = {};
    kits.forEach((kit) => {
      (kit.accessories || [])
        .filter((item) => item.status === 'active')
        .forEach((item) => {
          const key = item.accessoryType || 'Other Accessory';
          used[key] = (used[key] || 0) + (item.quantity || 0);
        });
    });
    const inventory = await InventoryItem.find({
      $or: [
        { category: { $regex: 'cable|adapter|accessory', $options: 'i' } },
        { name: { $regex: 'cable|adapter|hdmi|lan', $options: 'i' } },
      ],
    }).lean();
    return {
      kitQuantities: used,
      inventory: inventory.map((item) => ({
        id: item._id,
        itemCode: item.itemCode,
        name: item.name,
        quantity: item.quantity,
        status: item.status,
        location: [item.warehouse, item.shelf, item.bin].filter(Boolean).join(' / '),
      })),
    };
  }

  async exceptions() {
    const kits = await populateKit(
      ITSystem.find({
        $or: [
          { 'components.status': { $in: ['missing', 'damaged', 'under-repair'] } },
          { 'accessories.status': { $in: ['missing', 'damaged'] } },
        ],
      })
    );
    return kits;
  }
}

module.exports = new WorkstationKitService();
