const mongoose = require('mongoose');
const ITSystem = require('../models/ITSystem');
const User = require('../models/User');
const SystemAllocationHistory = require('../models/SystemAllocationHistory');
const systemAudit = require('./systemAuditService');

function toDate(value) {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function normalizePayload(payload = {}) {
  const normalized = {
    assignedToUserId: payload.assigned_to_user_id || payload.assignedToUserId || payload.assignedToUser || null,
    assignedByUserId: payload.assigned_by_user_id || payload.assignedByUserId || payload.assignedByUser || null,
    startDate: toDate(payload.start_date || payload.startDate),
    endDate: toDate(payload.end_date || payload.endDate),
    assignmentReason: String(payload.assignment_reason || payload.assignmentReason || '').trim(),
    notes: String(payload.notes || '').trim(),
    department: String(payload.department || '').trim(),
    role: String(payload.role || '').trim(),
    isManualEntry: payload.is_manual_entry !== undefined ? Boolean(payload.is_manual_entry) : true,
    isCurrentAssignment: Boolean(payload.is_current_assignment || payload.isCurrentAssignment),
    importedSource: payload.imported_source || payload.importedSource || null,
  };
  console.log('[manual-history] normalized payload:', {
    ...normalized,
    startDate: normalized.startDate?.toISOString?.() || null,
    endDate: normalized.endDate?.toISOString?.() || null,
  });
  return normalized;
}

function validateEntryBasics(entry) {
  if (!entry.startDate) {
    console.log('[manual-history] validation failed: missing/invalid start_date');
    return 'start_date is required and must be a valid date.';
  }
  if (entry.endDate && entry.endDate < entry.startDate) {
    console.log('[manual-history] validation failed: end_date before start_date');
    return 'end_date cannot be before start_date.';
  }
  if (entry.isCurrentAssignment && entry.endDate) {
    console.log('[manual-history] validation failed: current assignment has end_date');
    return 'Current assignment cannot have an end_date.';
  }
  return null;
}

function hasOverlap(aStart, aEnd, bStart, bEnd) {
  const endA = aEnd || new Date('9999-12-31T23:59:59.999Z');
  const endB = bEnd || new Date('9999-12-31T23:59:59.999Z');
  return aStart <= endB && bStart <= endA;
}

async function validateChronologyAndOverlap(systemId, entry, ignoreId = null, session = null) {
  const query = { system: systemId };
  if (ignoreId) query._id = { $ne: ignoreId };
  const existing = await SystemAllocationHistory.find(query)
    .select('_id startDate endDate isCurrentAssignment')
    .sort({ startDate: 1, createdAt: 1 })
    .session(session);

  if (entry.isCurrentAssignment && existing.some((item) => item.isCurrentAssignment)) {
    console.log('[manual-history] validation failed: duplicate current assignment', {
      systemId: String(systemId),
    });
    return 'Only one current assignment is allowed per system.';
  }

  for (const row of existing) {
    if (hasOverlap(entry.startDate, entry.endDate, row.startDate, row.endDate)) {
      console.log('[manual-history] validation failed: overlap detected', {
        systemId: String(systemId),
        againstHistoryId: String(row._id),
      });
      return 'Assignment periods cannot overlap.';
    }
  }

  return null;
}

async function ensureSystemAndUsers({ systemId, assignedToUserId, assignedByUserId }, session = null) {
  const [system, assignedTo, assignedBy] = await Promise.all([
    ITSystem.findById(systemId).session(session),
    assignedToUserId ? User.findById(assignedToUserId).session(session) : Promise.resolve(null),
    assignedByUserId ? User.findById(assignedByUserId).session(session) : Promise.resolve(null),
  ]);

  if (!system) return { error: 'System not found.' };
  if (assignedToUserId && !assignedTo) return { error: 'Assigned user not found.' };
  if (assignedByUserId && !assignedBy) return { error: 'Assigned by user not found.' };
  return { system, assignedTo, assignedBy };
}

async function syncSystemCurrentAssignment(system, entry, session = null) {
  if (!entry.isCurrentAssignment) return;
  system.assignedTo = entry.assignedToUser || null;
  system.assignmentStartDate = entry.startDate || null;
  system.department = entry.department || system.department || '';
  system.status = entry.assignedToUser ? 'Assigned' : 'Available';
  await system.save({ session });
}

function toHistoryResponse(doc) {
  if (!doc) return null;
  return {
    _id: doc._id,
    system_id: doc.system,
    assigned_to_user_id: doc.assignedToUser?._id || doc.assignedToUser || null,
    assigned_to_user_name: doc.assignedToUser?.name || 'Unknown / Legacy',
    assigned_by_user_id: doc.assignedByUser?._id || doc.assignedByUser || null,
    assigned_by_user_name: doc.assignedByUser?.name || null,
    start_date: doc.startDate,
    end_date: doc.endDate,
    assignment_reason: doc.assignmentReason || '',
    notes: doc.notes || '',
    department: doc.department || '',
    role: doc.role || '',
    is_manual_entry: Boolean(doc.isManualEntry),
    is_current_assignment: Boolean(doc.isCurrentAssignment),
    imported_source: doc.importedSource || null,
    created_at: doc.createdAt,
    updated_at: doc.updatedAt,
  };
}

function toTimelineEventFromManual(entry) {
  const title = entry.is_current_assignment
    ? `Current assignment: ${entry.assigned_to_user_name || 'Unknown'}`
    : `Manual assignment: ${entry.assigned_to_user_name || 'Unknown'}`;
  return {
    _id: `manual-${entry._id}`,
    eventType: 'note',
    title,
    description: entry.assignment_reason || entry.notes || 'Manual allocation history entry',
    createdAt: entry.start_date || entry.created_at,
    performedByName: entry.assigned_by_user_name || 'Admin',
    metadata: {
      isManualEntry: true,
      importedSource: entry.imported_source,
      isCurrentAssignment: entry.is_current_assignment,
      replaced: Boolean(entry.end_date),
      historyEntryId: entry._id,
      startDate: entry.start_date,
      endDate: entry.end_date,
      assignedToUserName: entry.assigned_to_user_name,
      assignedToUserId: entry.assigned_to_user_id,
      assignmentReason: entry.assignment_reason,
      notes: entry.notes,
      department: entry.department,
      role: entry.role,
    },
  };
}

function buildAssignmentTimelineFromManualEntries(entries = []) {
  const sorted = [...entries].sort((a, b) => {
    const aDate = a.start_date || a.created_at;
    const bDate = b.start_date || b.created_at;
    return new Date(aDate) - new Date(bDate);
  });

  const events = [];
  let previous = null;
  for (const entry of sorted) {
    const currentName = entry.assigned_to_user_name || 'Unknown';
    const previousName = previous?.assigned_to_user_name || 'Unassigned';
    const isReassignment = Boolean(previous && previous.assigned_to_user_id && entry.assigned_to_user_id);
    const isUnassign = Boolean(previous && previous.assigned_to_user_id && !entry.assigned_to_user_id);

    let eventType = 'assigned';
    let title = `Assigned to ${currentName}`;
    let description = `System assigned to ${currentName}.`;

    if (isReassignment) {
      eventType = 'reassigned';
      title = `Reassigned to ${currentName}`;
      description = `Transferred from ${previousName} to ${currentName}.`;
    } else if (isUnassign) {
      eventType = 'unassigned';
      title = 'Returned / Unassigned';
      description = `Previously assigned to ${previousName}. System is now available.`;
    }

    events.push({
      _id: `manual-assignment-${entry._id}`,
      eventType,
      title,
      description: entry.assignment_reason || entry.notes || description,
      createdAt: entry.start_date || entry.created_at,
      performedByName: entry.assigned_by_user_name || 'Admin',
      metadata: {
        isManualEntry: true,
        importedSource: entry.imported_source,
        isCurrentAssignment: entry.is_current_assignment,
        replaced: Boolean(entry.end_date),
        historyEntryId: entry._id,
        startDate: entry.start_date,
        endDate: entry.end_date,
        assignedToUserName: entry.assigned_to_user_name,
        assignedToUserId: entry.assigned_to_user_id,
        previousUserName: previousName,
        assignmentReason: entry.assignment_reason,
        notes: entry.notes,
        department: entry.department,
        role: entry.role,
      },
    });
    previous = entry;
  }
  return events;
}

async function createManualHistory({ systemId, payload, reqUser }) {
  console.log('[manual-history] create requested', {
    systemId: String(systemId),
    byUser: reqUser?._id ? String(reqUser._id) : null,
    payload,
  });
  const normalized = normalizePayload(payload);
  const basicError = validateEntryBasics(normalized);
  if (basicError) return { status: 400, body: { message: basicError } };

  const session = await mongoose.startSession();
  try {
    let response;
    await session.withTransaction(async () => {
      const refs = await ensureSystemAndUsers(
        {
          systemId,
          assignedToUserId: normalized.assignedToUserId,
          assignedByUserId: normalized.assignedByUserId || reqUser?._id,
        },
        session
      );
      if (refs.error) {
        console.log('[manual-history] create failed refs:', refs.error);
        response = { status: 404, body: { message: refs.error } };
        return;
      }

      const overlapError = await validateChronologyAndOverlap(systemId, normalized, null, session);
      if (overlapError) {
        console.log('[manual-history] create failed chronology/overlap:', overlapError);
        response = { status: 400, body: { message: overlapError } };
        return;
      }

      if (normalized.isCurrentAssignment) {
        await SystemAllocationHistory.updateMany(
          { system: systemId, isCurrentAssignment: true },
          { $set: { isCurrentAssignment: false, endDate: normalized.startDate } },
          { session }
        );
      }

      const created = await SystemAllocationHistory.create(
        [
          {
            system: systemId,
            assignedToUser: normalized.assignedToUserId || null,
            assignedByUser: normalized.assignedByUserId || reqUser?._id || null,
            startDate: normalized.startDate,
            endDate: normalized.endDate,
            assignmentReason: normalized.assignmentReason,
            notes: normalized.notes,
            department: normalized.department,
            role: normalized.role,
            isManualEntry: normalized.isManualEntry,
            isCurrentAssignment: normalized.isCurrentAssignment,
            importedSource: normalized.importedSource,
          },
        ],
        { session }
      );
      const createdDoc = created[0];

      await syncSystemCurrentAssignment(refs.system, createdDoc, session);

      await systemAudit.logEvent({
        system: refs.system,
        eventType: 'note',
        title: 'Manual History Created',
        description: `Manual history entry created for ${refs.assignedTo?.name || 'Unknown / Legacy'}.`,
        metadata: {
          action: 'manual_history_create',
          historyEntryId: createdDoc._id,
          newValues: toHistoryResponse(createdDoc),
        },
        performedBy: reqUser?._id,
        performedByName: reqUser?.name || 'Unknown',
      });

      const populated = await SystemAllocationHistory.findById(createdDoc._id)
        .populate('assignedToUser', 'name email employeeId')
        .populate('assignedByUser', 'name email employeeId')
        .session(session);
      response = { status: 201, body: { entry: toHistoryResponse(populated) } };
    });

    return response || { status: 500, body: { message: 'Could not create manual history entry.' } };
  } finally {
    session.endSession();
  }
}

async function updateManualHistory({ historyId, payload, reqUser }) {
  console.log('[manual-history] update requested', {
    historyId: String(historyId),
    byUser: reqUser?._id ? String(reqUser._id) : null,
    payload,
  });
  const normalized = normalizePayload(payload);
  const basicError = validateEntryBasics(normalized);
  if (basicError) return { status: 400, body: { message: basicError } };

  const session = await mongoose.startSession();
  try {
    let response;
    await session.withTransaction(async () => {
      const existing = await SystemAllocationHistory.findById(historyId).session(session);
      if (!existing) {
        console.log('[manual-history] update failed: entry not found', { historyId: String(historyId) });
        response = { status: 404, body: { message: 'Manual history entry not found.' } };
        return;
      }

      const refs = await ensureSystemAndUsers(
        {
          systemId: existing.system,
          assignedToUserId: normalized.assignedToUserId,
          assignedByUserId: normalized.assignedByUserId || reqUser?._id,
        },
        session
      );
      if (refs.error) {
        console.log('[manual-history] update failed refs:', refs.error);
        response = { status: 404, body: { message: refs.error } };
        return;
      }

      const overlapError = await validateChronologyAndOverlap(existing.system, normalized, existing._id, session);
      if (overlapError) {
        console.log('[manual-history] update failed chronology/overlap:', overlapError);
        response = { status: 400, body: { message: overlapError } };
        return;
      }

      if (normalized.isCurrentAssignment) {
        await SystemAllocationHistory.updateMany(
          { system: existing.system, _id: { $ne: existing._id }, isCurrentAssignment: true },
          { $set: { isCurrentAssignment: false, endDate: normalized.startDate } },
          { session }
        );
      }

      const oldValues = toHistoryResponse(existing);
      existing.assignedToUser = normalized.assignedToUserId || null;
      existing.assignedByUser = normalized.assignedByUserId || reqUser?._id || null;
      existing.startDate = normalized.startDate;
      existing.endDate = normalized.endDate;
      existing.assignmentReason = normalized.assignmentReason;
      existing.notes = normalized.notes;
      existing.department = normalized.department;
      existing.role = normalized.role;
      existing.isManualEntry = normalized.isManualEntry;
      existing.isCurrentAssignment = normalized.isCurrentAssignment;
      existing.importedSource = normalized.importedSource;
      await existing.save({ session });

      await syncSystemCurrentAssignment(refs.system, existing, session);

      await systemAudit.logEvent({
        system: refs.system,
        eventType: 'note',
        title: 'Manual History Updated',
        description: 'Manual history entry updated.',
        metadata: {
          action: 'manual_history_update',
          historyEntryId: existing._id,
          oldValues,
          newValues: toHistoryResponse(existing),
        },
        performedBy: reqUser?._id,
        performedByName: reqUser?.name || 'Unknown',
      });

      const populated = await SystemAllocationHistory.findById(existing._id)
        .populate('assignedToUser', 'name email employeeId')
        .populate('assignedByUser', 'name email employeeId')
        .session(session);
      response = { status: 200, body: { entry: toHistoryResponse(populated) } };
    });

    return response || { status: 500, body: { message: 'Could not update manual history entry.' } };
  } finally {
    session.endSession();
  }
}

async function deleteManualHistory({ historyId, reqUser }) {
  const session = await mongoose.startSession();
  try {
    let response;
    await session.withTransaction(async () => {
      const existing = await SystemAllocationHistory.findById(historyId).session(session);
      if (!existing) {
        response = { status: 404, body: { message: 'Manual history entry not found.' } };
        return;
      }
      const system = await ITSystem.findById(existing.system).session(session);
      if (!system) {
        response = { status: 404, body: { message: 'System not found.' } };
        return;
      }

      const oldValues = toHistoryResponse(existing);
      await SystemAllocationHistory.findByIdAndDelete(historyId, { session });

      if (existing.isCurrentAssignment) {
        const fallback = await SystemAllocationHistory.findOne({ system: system._id })
          .sort({ startDate: -1, createdAt: -1 })
          .session(session);
        if (fallback) {
          fallback.isCurrentAssignment = true;
          fallback.endDate = null;
          await fallback.save({ session });
          await syncSystemCurrentAssignment(system, fallback, session);
        } else {
          system.assignedTo = null;
          system.assignmentStartDate = null;
          system.status = 'Available';
          await system.save({ session });
        }
      }

      await systemAudit.logEvent({
        system,
        eventType: 'note',
        title: 'Manual History Deleted',
        description: 'Manual history entry deleted.',
        metadata: {
          action: 'manual_history_delete',
          historyEntryId: historyId,
          oldValues,
        },
        performedBy: reqUser?._id,
        performedByName: reqUser?.name || 'Unknown',
      });

      response = { status: 200, body: { message: 'Manual history entry deleted.' } };
    });

    return response || { status: 500, body: { message: 'Could not delete manual history entry.' } };
  } finally {
    session.endSession();
  }
}

async function getFullHistory(systemId) {
  const system = await ITSystem.findById(systemId).select('_id assignedTo assignmentStartDate');
  if (!system) return { status: 404, body: { message: 'System not found.' } };

  const [auditTimeline, manualEntries] = await Promise.all([
    systemAudit.getTimeline(systemId, { page: 1, limit: 200 }),
    SystemAllocationHistory.find({ system: systemId })
      .sort({ startDate: 1, createdAt: 1 })
      .populate('assignedToUser', 'name email employeeId')
      .populate('assignedByUser', 'name email employeeId')
      .lean(),
  ]);

  const manualMapped = manualEntries.map((entry) => toHistoryResponse(entry));
  const manualTimelineEvents = manualMapped.map(toTimelineEventFromManual);
  const manualAssignmentEvents = buildAssignmentTimelineFromManualEntries(manualMapped);

  // If manual allocation history exists, it becomes the source of truth for assignment-chain logs.
  const filteredAuditEvents = manualMapped.length
    ? auditTimeline.events.filter((e) => {
        if (['assigned', 'unassigned', 'reassigned'].includes(e.eventType)) return false;
        const action = e?.metadata?.action;
        if (
          action === 'manual_history_create' ||
          action === 'manual_history_update' ||
          action === 'manual_history_delete' ||
          action === 'timeline_rebuild'
        ) {
          return false;
        }
        return true;
      })
    : auditTimeline.events;

  const displayManualNoteEvents = manualMapped.length ? [] : manualTimelineEvents;
  const combinedTimeline = [...filteredAuditEvents, ...displayManualNoteEvents, ...manualAssignmentEvents].sort((a, b) => {
    const aStart = a.metadata?.startDate || a.createdAt;
    const bStart = b.metadata?.startDate || b.createdAt;
    return new Date(bStart) - new Date(aStart);
  });

  return {
    status: 200,
    body: {
      history: manualMapped,
      timeline: combinedTimeline,
    },
  };
}

async function rebuildTimeline(systemId, reqUser) {
  const full = await getFullHistory(systemId);
  if (full.status !== 200) return full;
  const system = await ITSystem.findById(systemId);
  await systemAudit.logEvent({
    system,
    eventType: 'note',
    title: 'Timeline Rebuilt',
    description: 'Manual and automatic history were merged for timeline view.',
    metadata: {
      action: 'timeline_rebuild',
      manualEntriesCount: full.body.history.length,
      totalTimelineEvents: full.body.timeline.length,
    },
    performedBy: reqUser?._id,
    performedByName: reqUser?.name || 'Unknown',
  });
  return full;
}

module.exports = {
  createManualHistory,
  updateManualHistory,
  deleteManualHistory,
  getFullHistory,
  rebuildTimeline,
  __test__: {
    normalizePayload,
    validateEntryBasics,
    hasOverlap,
  },
};
