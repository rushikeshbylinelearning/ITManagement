import React from 'react';

export function SectionCardTitle({ children, id }) {
  return (
    <div className="unified-system-modal__card-head">
      <h2 id={id} className="unified-system-modal__card-title">
        {children}
      </h2>
    </div>
  );
}

export default function SectionCard({
  children,
  featured = false,
  className = '',
  labelledBy,
  ariaLabel,
}) {
  return (
    <section
      className={[
        'unified-system-modal__card',
        featured ? 'unified-system-modal__card--featured' : '',
        className,
      ].filter(Boolean).join(' ')}
      aria-labelledby={labelledBy}
      aria-label={ariaLabel}
    >
      {children}
    </section>
  );
}
