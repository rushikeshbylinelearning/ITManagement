import React, { useMemo } from 'react';
import { format } from 'date-fns';
import {
  CirclePlus,
  User,
  ArrowLeftRight,
  Wrench,
  ToggleRight,
  MapPin,
  Building2,
  QrCode,
  StickyNote,
  Package,
} from 'lucide-react';
import Spinner from '@/components/ui/Spinner';
import '../../styles/SystemTimeline.css';

const EVENT_ICONS = {
  system_created: CirclePlus,
  assigned: User,
  unassigned: User,
  reassigned: ArrowLeftRight,
  hardware_change: Wrench,
  status_change: ToggleRight,
  location_change: MapPin,
  department_change: Building2,
  qr_regenerated: QrCode,
  note: StickyNote,
  specification_update: Package,
  warranty_update: Package,
};

function SystemTimeline({ events = [], loading = false, compact = false, premium = false }) {
  const rootClass = [
    'system-timeline',
    compact ? 'system-timeline--compact' : '',
    premium ? 'system-timeline--premium' : '',
  ].filter(Boolean).join(' ');
  const sortedEvents = useMemo(() => {
    return [...events].sort((a, b) => {
      const aDate = a?.metadata?.startDate || a?.createdAt;
      const bDate = b?.metadata?.startDate || b?.createdAt;
      return new Date(bDate || 0) - new Date(aDate || 0);
    });
  }, [events]);

  if (loading) {
    return (
      <div className={`system-timeline__state${compact ? ' system-timeline__state--compact' : ''}`}>
        <Spinner className={compact ? 'h-6 w-6' : 'h-9 w-9'} />
      </div>
    );
  }

  if (!sortedEvents.length) {
    return (
      <p className={`system-timeline__empty${compact ? ' system-timeline__empty--compact' : ''}`}>
        No lifecycle events recorded yet.
      </p>
    );
  }

  return (
    <div className={rootClass}>
      {sortedEvents.map((event, index) => {
        const Icon = EVENT_ICONS[event.eventType] || StickyNote;
        return (
          <article
            key={event._id}
            className="system-timeline__item"
            style={{ animationDelay: `${index * 0.05}s` }}
          >
            <div className="system-timeline__track">
              <span className="system-timeline__icon-wrap">
                <Icon className="system-timeline__icon" aria-hidden />
              </span>
            </div>
            <div className="system-timeline__content">
              <header className="system-timeline__header">
                <h3 className="system-timeline__title">{event.title}</h3>
                <time className="system-timeline__time">
                  {format(new Date(event.createdAt), 'MMM d, yyyy · h:mm a')}
                </time>
              </header>
              {(event.metadata?.isManualEntry || event.metadata?.importedSource || event.metadata?.isCurrentAssignment || event.metadata?.replaced) ? (
                <div className="system-timeline__badges">
                  {event.metadata?.isManualEntry ? <span className="system-timeline__badge">Manual Entry</span> : null}
                  {event.metadata?.importedSource ? <span className="system-timeline__badge system-timeline__badge--imported">Imported</span> : null}
                  {event.metadata?.isCurrentAssignment ? <span className="system-timeline__badge system-timeline__badge--current">Current Assignment</span> : null}
                  {event.metadata?.replaced ? <span className="system-timeline__badge system-timeline__badge--replaced">Replaced</span> : null}
                </div>
              ) : null}
              {event.description ? (
                <p className="system-timeline__description">{event.description}</p>
              ) : null}
              <p className="system-timeline__actor">
                {event.performedByName || event.performedBy?.name || 'System'}
              </p>
            </div>
          </article>
        );
      })}
    </div>
  );
}

export default SystemTimeline;
