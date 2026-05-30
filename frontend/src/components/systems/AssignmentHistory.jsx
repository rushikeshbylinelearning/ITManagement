import React, { useMemo } from 'react';
import { buildAssignmentHistory } from '@/utils/systemAssignmentHistory';
import Spinner from '@/components/ui/Spinner';

function AssignmentHistory({ events = [], system = null, loading = false, variant = 'default' }) {
  const periods = useMemo(
    () => buildAssignmentHistory(events, system?.assignedTo),
    [events, system?.assignedTo],
  );

  if (loading) {
    return (
      <div className="flex justify-center py-6">
        <Spinner className="h-7 w-7" />
      </div>
    );
  }

  if (!periods.length) {
    return (
      <p className="text-sm text-gray-500">No allocation history recorded yet.</p>
    );
  }

  const listClass = [
    'assignment-history-list',
    variant === 'premium' ? 'assignment-history-list--premium' : '',
  ].filter(Boolean).join(' ');

  return (
    <ul className={listClass}>
      {periods.map((period, index) => {
        const tone = period.replaced ? 'replaced' : 'normal';
        const key = `${period.userId || period.userName}-${period.from || index}`;
        return (
          <li
            key={key}
            className={`assignment-history-item assignment-history-item--${tone}${period.isCurrent ? ' assignment-history-item--current' : ''}`}
          >
            <div className="assignment-history-item__main">
              <span className="assignment-history-item__name">{period.userName}</span>
              {period.isCurrent ? (
                <span className="assignment-history-item__badge">Current</span>
              ) : null}
              {period.replaced ? (
                <span className="assignment-history-item__badge assignment-history-item__badge--replaced">
                  Replaced
                </span>
              ) : null}
              {period.isManualEntry ? (
                <span className="assignment-history-item__badge assignment-history-item__badge--manual">
                  Manual Entry
                </span>
              ) : null}
              {period.importedSource ? (
                <span className="assignment-history-item__badge assignment-history-item__badge--imported">
                  Imported
                </span>
              ) : null}
            </div>
            <p className="assignment-history-item__range">{period.dateRange}</p>
          </li>
        );
      })}
    </ul>
  );
}

export default AssignmentHistory;
