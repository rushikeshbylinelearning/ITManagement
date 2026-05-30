import { format } from 'date-fns';

const ASSIGNMENT_EVENT_TYPES = new Set(['assigned', 'unassigned', 'reassigned']);

function formatRange(from, to, isCurrent) {
  const fromStr = from ? format(new Date(from), 'MMM d, yyyy') : '—';
  if (isCurrent) return `${fromStr} → Present`;
  const toStr = to ? format(new Date(to), 'MMM d, yyyy') : '—';
  return `${fromStr} → ${toStr}`;
}

/**
 * Build assignee periods from audit events (oldest → newest processing).
 * replaced === true when assignment ended due to reassignment (show red).
 */
export function buildAssignmentHistory(events = [], currentAssignee = null) {
  const manualPeriods = events
    .filter((e) => Boolean(e?.metadata?.isManualEntry))
    .map((e) => ({
      userId: e.metadata?.assignedToUserId ? String(e.metadata.assignedToUserId) : null,
      userName: e.metadata?.assignedToUserName || 'Unknown / Legacy',
      from: e.metadata?.startDate || e.createdAt || null,
      to: e.metadata?.endDate || null,
      replaced: Boolean(e.metadata?.replaced),
      isCurrent: Boolean(e.metadata?.isCurrentAssignment),
      isManualEntry: true,
      importedSource: e.metadata?.importedSource || null,
    }));
  if (manualPeriods.length) {
    return manualPeriods
      .sort((a, b) => new Date(b.from || 0) - new Date(a.from || 0))
      .map((p) => ({
        ...p,
        dateRange: formatRange(p.from, p.to, p.isCurrent),
      }));
  }

  const assignmentEvents = events
    .filter((e) => ASSIGNMENT_EVENT_TYPES.has(e.eventType))
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));

  const periods = [];
  let open = null;

  const closeOpen = (endAt, replaced) => {
    if (!open) return;
    periods.push({
      userId: open.userId,
      userName: open.userName,
      from: open.from,
      to: endAt,
      replaced: Boolean(replaced),
      isCurrent: false,
    });
    open = null;
  };

  for (const event of assignmentEvents) {
    const at = event.createdAt;
    const meta = event.metadata || {};

    if (event.eventType === 'assigned') {
      closeOpen(at, false);
      open = {
        userId: meta.newUserId ? String(meta.newUserId) : null,
        userName: meta.newUserName || 'Unknown',
        from: at,
      };
    } else if (event.eventType === 'reassigned') {
      if (open) {
        closeOpen(at, true);
      } else if (meta.previousUserName) {
        periods.push({
          userId: meta.previousUserId ? String(meta.previousUserId) : null,
          userName: meta.previousUserName,
          from: null,
          to: at,
          replaced: true,
          isCurrent: false,
        });
      }
      open = {
        userId: meta.newUserId ? String(meta.newUserId) : null,
        userName: meta.newUserName || 'Unknown',
        from: at,
      };
    } else if (event.eventType === 'unassigned') {
      if (open) {
        closeOpen(at, false);
      } else if (meta.previousUserName) {
        periods.push({
          userId: meta.previousUserId ? String(meta.previousUserId) : null,
          userName: meta.previousUserName,
          from: null,
          to: at,
          replaced: false,
          isCurrent: false,
        });
      }
    }
  }

  if (open) {
    periods.push({
      ...open,
      to: null,
      replaced: false,
      isCurrent: true,
    });
  }

  const currentId = currentAssignee?._id ? String(currentAssignee._id) : null;
  if (currentId && !periods.some((p) => p.isCurrent && p.userId === currentId)) {
    periods.push({
      userId: currentId,
      userName: currentAssignee.name || currentAssignee.employeeId || 'Unknown',
      from: currentAssignee.assignmentStartDate || null,
      to: null,
      replaced: false,
      isCurrent: true,
    });
  }

  return periods
    .map((p) => ({
      ...p,
      dateRange: formatRange(p.from, p.to, p.isCurrent),
    }))
    .reverse();
}

export function systemDetailMetaLabel(assetType) {
  if (assetType === 'Laptop') return 'Laptop';
  return 'System';
}
