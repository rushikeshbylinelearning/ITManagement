// Central export for all Mongoose models

module.exports = {
  User: require('./User'),
  Asset: require('./Asset'),
  InventoryItem: require('./InventoryItem'),
  HRInventoryItem: require('./HRInventoryItem'),
  RoboticsInventory: require('./RoboticsInventory'),
  ComponentType: require('./ComponentType'),
  DeviceType: require('./DeviceType'),
  ITSystem: require('./ITSystem'),
  SystemCounter: require('./SystemCounter'),
  SystemAllocationHistory: require('./SystemAllocationHistory'),
  SystemAuditEvent: require('./SystemAuditEvent'),
  Allocation: require('./Allocation'),
  SoftwareInstallation: require('./SoftwareInstallation'),
  SoftwareAccount: require('./SoftwareAccount'),
  AssetTransaction: require('./AssetTransaction'),

  Announcement: require('./Announcement'),
  AttendanceLog: require('./AttendanceLog'),
  RegistrationToken: require('./RegistrationToken'),
  SSOAuditEvent: require('./SSOAuditEvent'),
};
