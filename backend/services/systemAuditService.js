const SystemAuditEvent = require('../models/SystemAuditEvent');

async function logEvent({
  system,
  systemIdLabel,
  eventType,
  title,
  description = '',
  metadata = {},
  performedBy,
  performedByName,
}) {
  return SystemAuditEvent.create({
    system: system._id || system,
    systemIdLabel: systemIdLabel || system.systemId,
    eventType,
    title,
    description,
    metadata,
    performedBy: performedBy?._id || performedBy || null,
    performedByName: performedByName || performedBy?.name || 'System',
  });
}

function actorFromReq(req) {
  return {
    performedBy: req.user?._id,
    performedByName: req.user?.name || 'Unknown',
  };
}

async function logSystemCreated(system, req, initialConfig = {}) {
  return logEvent({
    system,
    systemIdLabel: system.systemId,
    eventType: 'system_created',
    title: 'System Created',
    description: `${system.systemId} registered in IT asset tracking.`,
    metadata: { initialConfig, assetType: system.assetType, status: system.status },
    ...actorFromReq(req),
  });
}

async function logAssignmentChange(system, req, { previousUser, newUser, action }) {
  const prevName = previousUser?.name || previousUser?.employeeId || 'Unassigned';
  const newName = newUser?.name || newUser?.employeeId || 'Unassigned';

  let eventType = 'assigned';
  let title = `Assigned to ${newName}`;
  let description = `System assigned to ${newName}.`;

  if (action === 'unassign') {
    eventType = 'unassigned';
    title = 'Returned / Unassigned';
    description = `Previously assigned to ${prevName}. System is now available.`;
  } else if (action === 'reassign') {
    eventType = 'reassigned';
    title = `Reassigned to ${newName}`;
    description = `Transferred from ${prevName} to ${newName}.`;
  }

  return logEvent({
    system,
    systemIdLabel: system.systemId,
    eventType,
    title,
    description,
    metadata: {
      previousUserId: previousUser?._id || previousUser,
      previousUserName: prevName,
      newUserId: newUser?._id || newUser,
      newUserName: newName,
      department: system.department,
      location: system.location,
      seatNo: system.seatNo,
    },
    ...actorFromReq(req),
  });
}

async function logStatusChange(system, req, { fromStatus, toStatus, reason }) {
  return logEvent({
    system,
    systemIdLabel: system.systemId,
    eventType: 'status_change',
    title: `Status: ${fromStatus} → ${toStatus}`,
    description: reason || `Status changed from ${fromStatus} to ${toStatus}.`,
    metadata: { fromStatus, toStatus, reason },
    ...actorFromReq(req),
  });
}

async function logHardwareChange(system, req, { component, previousValue, newValue, reason }) {
  return logEvent({
    system,
    systemIdLabel: system.systemId,
    eventType: 'hardware_change',
    title: `${component} Updated`,
    description: reason || `${component} changed from "${previousValue || '—'}" to "${newValue || '—'}".`,
    metadata: { component, previousValue, newValue, reason },
    ...actorFromReq(req),
  });
}

async function logFieldChanges(system, req, changes) {
  const entries = [];
  for (const change of changes) {
    if (change.type === 'location_change') {
      entries.push(
        logEvent({
          system,
          systemIdLabel: system.systemId,
          eventType: 'location_change',
          title: 'Location Updated',
          description: `Location changed from "${change.from || '—'}" to "${change.to || '—'}".`,
          metadata: change,
          ...actorFromReq(req),
        })
      );
    } else if (change.type === 'department_change') {
      entries.push(
        logEvent({
          system,
          systemIdLabel: system.systemId,
          eventType: 'department_change',
          title: 'Department Updated',
          description: `Department changed from "${change.from || '—'}" to "${change.to || '—'}".`,
          metadata: change,
          ...actorFromReq(req),
        })
      );
    } else if (change.type === 'specification_update') {
      entries.push(
        logEvent({
          system,
          systemIdLabel: system.systemId,
          eventType: 'specification_update',
          title: `${change.field} Updated`,
          description: `${change.field} changed from "${change.from || '—'}" to "${change.to || '—'}".`,
          metadata: change,
          ...actorFromReq(req),
        })
      );
    }
  }
  return Promise.all(entries);
}

async function getTimeline(systemId, { page = 1, limit = 50 } = {}) {
  const skip = (page - 1) * limit;
  const [events, total] = await Promise.all([
    SystemAuditEvent.find({ system: systemId })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('performedBy', 'name email employeeId')
      .lean(),
    SystemAuditEvent.countDocuments({ system: systemId }),
  ]);
  return { events, total, page, pages: Math.ceil(total / limit) };
}

module.exports = {
  logEvent,
  logSystemCreated,
  logAssignmentChange,
  logStatusChange,
  logHardwareChange,
  logFieldChanges,
  getTimeline,
  actorFromReq,
};
