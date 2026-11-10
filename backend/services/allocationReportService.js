const Allocation = require('../models/Allocation');
const SoftwareInstallation = require('../models/SoftwareInstallation');
const { jsonToCSV } = require('../utils/csvHelpers');
const {
  buildAllocationReportRow,
  reportFieldOrder,
} = require('./workstationHelpers');

const populateAllocations = () =>
  Allocation.find({ itemModel: 'ITSystem' })
    .populate('allocatedTo', 'name email referenceCode employeeId role department')
    .populate({
      path: 'item',
      populate: [
        { path: 'components.asset' },
        { path: 'accessories.inventoryItem', select: 'name itemCode' },
        { path: 'assignedTo', select: 'name referenceCode employeeId role' },
      ],
    })
    .sort({ allocationDate: -1, createdAt: -1 });

async function buildReportRows({ status, allocatedTo } = {}) {
  const query = { itemModel: 'ITSystem' };
  if (status) query.status = status;
  if (allocatedTo) query.allocatedTo = allocatedTo;

  const allocations = await Allocation.find(query)
    .populate('allocatedTo', 'name email referenceCode employeeId role department')
    .populate({
      path: 'item',
      populate: [
        { path: 'components.asset' },
        { path: 'accessories.inventoryItem', select: 'name itemCode' },
        { path: 'assignedTo', select: 'name referenceCode employeeId role' },
      ],
    })
    .sort({ allocationDate: -1, createdAt: -1 })
    .lean();

  const workstationIds = allocations
    .map((allocation) => allocation.item?._id)
    .filter(Boolean);
  const software = await SoftwareInstallation.find({
    workstation: { $in: workstationIds },
  }).lean();
  const softwareByKit = software.reduce((acc, item) => {
    const key = String(item.workstation);
    acc[key] = acc[key] || [];
    acc[key].push(item);
    return acc;
  }, {});

  return allocations.map((allocation) =>
    buildAllocationReportRow({
      user: allocation.allocatedTo,
      system: allocation.item,
      allocation,
      software: softwareByKit[String(allocation.item?._id)] || [],
    })
  );
}

async function exportCsv(filters) {
  const rows = await buildReportRows(filters);
  if (!rows.length) {
    return jsonToCSV(
      [
        reportFieldOrder.reduce((acc, field) => {
          acc[field] = '';
          return acc;
        }, {}),
      ],
      reportFieldOrder
    );
  }
  return jsonToCSV(rows, reportFieldOrder);
}

module.exports = {
  populateAllocations,
  buildReportRows,
  exportCsv,
};
