import React from 'react';

export default function InfoField({ label, value, mono, truncate }) {
  return (
    <div className="unified-system-modal__info-field">
      <span className="unified-system-modal__info-label">{label}</span>
      <span
        className={[
          'unified-system-modal__info-value',
          mono ? 'unified-system-modal__info-value--mono' : '',
          truncate ? 'unified-system-modal__info-value--truncate' : '',
        ].filter(Boolean).join(' ')}
        title={truncate && value ? String(value) : undefined}
      >
        {value || '—'}
      </span>
    </div>
  );
}
