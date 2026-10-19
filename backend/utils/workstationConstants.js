const ACCESSORY_TYPES = [
  'CPU Power Cable',
  'Monitor Power Cable',
  'HDMI Cable',
  'DisplayPort Cable',
  'LAN Cable',
  'USB Adapter',
  'Power Adapter',
  'Other Accessory',
];

const HARDWARE_ROLES = [
  'cpu',
  'desktop',
  'monitor',
  'keyboard',
  'mouse',
  'ups',
  'headset',
  'other',
];

const COMPONENT_STATUSES = [
  'active',
  'returned',
  'replaced',
  'missing',
  'damaged',
  'under-repair',
];

const KIT_STATUSES = ['available', 'allocated', 'maintenance', 'retired', 'pending'];

const TRANSACTION_ACTIONS = [
  'allocated',
  'returned',
  'partial-return',
  'transferred',
  'repair',
  'replacement',
  'condition-changed',
  'quantity-adjusted',
  'component-added',
  'component-removed',
  'software-associated',
  'software-removed',
  'acknowledged',
  'status-changed',
  'allocation_deleted',
  'allocation_updated',
];

const LICENCE_TYPES = [
  'oem',
  'retail',
  'volume',
  'subscription',
  'device',
  'user',
  'other',
];

const INSTALLATION_STATUSES = [
  'installed',
  'not-installed',
  'pending',
  'uninstalled',
];

const REPORT_COLUMNS = [
  'Employee Code',
  'Employee Name',
  'Role',
  'Monitor make',
  'Monitor Serial No',
  'Keyboard make',
  'KB Serial No',
  'Mouse make',
  'Mouse Serial No',
  'CPU Box',
  'CPU Serial No',
  'Processor',
  'GPU',
  'RAM',
  'HDD',
];

const OPTIONAL_REPORT_COLUMNS = [
  'Workstation ID',
  'System ID',
  'Allocation ID',
  'Allocation Date',
  'Status',
  'Accessories Summary',
  'Software Summary',
];

module.exports = {
  ACCESSORY_TYPES,
  HARDWARE_ROLES,
  COMPONENT_STATUSES,
  KIT_STATUSES,
  TRANSACTION_ACTIONS,
  LICENCE_TYPES,
  INSTALLATION_STATUSES,
  REPORT_COLUMNS,
  OPTIONAL_REPORT_COLUMNS,
};
