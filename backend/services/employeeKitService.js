const mongoose = require('mongoose');
const User = require('../models/User');
const ITSystem = require('../models/ITSystem');
const Allocation = require('../models/Allocation');
const SoftwareInstallation = require('../models/SoftwareInstallation');
const SoftwareAccount = require('../models/SoftwareAccount');
const { sanitizeSoftware } = require('./workstationHelpers');
const { AppError } = require('../utils/errorHandler');

const ACTIVE_ALLOCATION = ['active', 'overdue', 'partial-return'];

const escapeRegex = (value) => String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Staff directory view: lists employees alongside counts and previews of
 * everything allocated to them (Asset Allocations, Workstation Kits,
 * Software Installations, and Software Logins).
 */
const listEmployeeKits = async ({ search, page = 1, limit = 20 } = {}) => {
  const [allocations, kits, software, accounts] = await Promise.all([
    Allocation.find({ status: { $in: ACTIVE_ALLOCATION } })
      .select('allocatedTo itemName itemCode componentKind itemType')
      .lean(),
    ITSystem.find({ assignedTo: { $ne: null } })
      .select('assignedTo name workstationId systemId status')
      .lean(),
    SoftwareInstallation.find({ assignedTo: { $ne: null } })
      .select('assignedTo name')
      .lean(),
    SoftwareAccount.find({ 'allocatedTo.0': { $exists: true } })
      .select('allocatedTo accountName loginId expiryDate status')
      .lean(),
  ]);

  const byUser = new Map();
  const bucket = (id) => {
    const key = String(id);
    if (!byUser.has(key)) {
      byUser.set(key, {
        allocations: [],
        kits: [],
        software: [],
        accounts: [],
      });
    }
    return byUser.get(key);
  };

  for (const item of allocations) {
    if (item.allocatedTo) bucket(item.allocatedTo).allocations.push(item);
  }
  for (const kit of kits) {
    if (kit.assignedTo) bucket(kit.assignedTo).kits.push(kit);
  }
  for (const sw of software) {
    if (sw.assignedTo) bucket(sw.assignedTo).software.push(sw);
  }
  for (const acc of accounts) {
    for (const uid of acc.allocatedTo || []) {
      bucket(uid).accounts.push(acc);
    }
  }

  const userQuery = { isActive: { $ne: false } };
  if (search) {
    const rx = { $regex: escapeRegex(search), $options: 'i' };
    userQuery.$or = [
      { name: rx },
      { email: rx },
      { referenceCode: rx },
      { employeeId: rx },
      { department: rx },
    ];
  } else if (byUser.size > 0) {
    // By default show employees who have at least one hardware, kit, software, or login allocation
    userQuery._id = { $in: [...byUser.keys()] };
  }

  const [users, total] = await Promise.all([
    User.find(userQuery)
      .select('name email referenceCode employeeId department role isActive')
      .sort({ name: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    User.countDocuments(userQuery),
  ]);

  const employees = users.map((user) => {
    const data = byUser.get(String(user._id)) || {
      allocations: [],
      kits: [],
      software: [],
      accounts: [],
    };
    return {
      user,
      summary: {
        kits: data.kits.length,
        allocations: data.allocations.length,
        software: data.software.length,
        accounts: data.accounts.length,
      },
      preview: {
        hardware: data.allocations
          .slice(0, 4)
          .map((a) => a.itemName || a.componentKind || a.itemCode)
          .filter(Boolean),
        accounts: data.accounts.slice(0, 4).map((a) => a.accountName).filter(Boolean),
        kits: data.kits.slice(0, 2).map((k) => k.workstationId || k.name).filter(Boolean),
      },
    };
  });

  return { employees, total };
};

/**
 * Everything allocated to one employee, pulled from the existing kit,
 * allocation, software and login records.
 */
const getEmployeeKit = async (userId, { includeStaffFields = false } = {}) => {
  if (!mongoose.isValidObjectId(userId)) {
    throw new AppError('Invalid employee id', 400);
  }

  const user = await User.findById(userId)
    .select('name email referenceCode employeeId department role isActive')
    .lean();
  if (!user) throw new AppError('Employee not found', 404);

  const [kits, allocations, accounts] = await Promise.all([
    ITSystem.find({ assignedTo: user._id })
      .select('name workstationId systemId status location assignedDate components accessories')
      .populate('components.asset', 'assetId name brand model serialNumber category')
      .lean(),
    Allocation.find({ allocatedTo: user._id, status: { $in: ACTIVE_ALLOCATION } })
      .select(
        'item itemModel itemType itemName itemCode componentKind quantity status allocationDate acknowledgedAt sourceDetails'
      )
      .populate('item', 'serialNumber brand model bylineDeviceId itemCode')
      .sort({ allocationDate: -1 })
      .lean(),
    SoftwareAccount.find({ allocatedTo: user._id })
      .select(
        includeStaffFields
          ? 'srNo accountName loginId subscriptionType expiryDate status notes'
          : 'srNo accountName loginId subscriptionType expiryDate status'
      )
      .sort({ accountName: 1 })
      .lean(),
  ]);

  const kitIds = kits.map((kit) => kit._id);
  const softwareRecords = await SoftwareInstallation.find({
    $or: [{ assignedTo: user._id }, { workstation: { $in: kitIds } }],
  })
    .populate('asset', 'assetId name')
    .sort({ name: 1 })
    .lean();

  const software = softwareRecords.map((record) => {
    const safe = sanitizeSoftware(record, { includeSecretHint: includeStaffFields });
    if (!includeStaffFields) delete safe.licenceKeyLast4;
    return safe;
  });

  return {
    user,
    kits,
    allocations,
    software,
    accounts,
    summary: {
      kits: kits.length,
      allocations: allocations.length,
      software: software.length,
      accounts: accounts.length,
    },
  };
};

module.exports = { getEmployeeKit, listEmployeeKits, ACTIVE_ALLOCATION };
