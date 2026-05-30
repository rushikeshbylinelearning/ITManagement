import React from 'react';

function Badge({ children, variant = 'default' }) {
  return <span className={`scan-badge scan-badge--${variant}`}>{children}</span>;
}

function warrantyVariant(state) {
  if (state === 'active') return 'success';
  if (state === 'expiring_soon') return 'warning';
  if (state === 'expired') return 'danger';
  return 'muted';
}

function statusVariant(status) {
  const map = {
    Available: 'success',
    Assigned: 'info',
    Repair: 'warning',
    Damaged: 'danger',
    Retired: 'muted',
    Scrapped: 'muted',
  };
  return map[status] || 'muted';
}

function FieldSection({ title, items }) {
  if (!items?.length) return null;
  return (
    <section className="scan-section">
      <h3 className="scan-section__title">{title}</h3>
      <dl className="scan-fields">
        {items.map(({ label, value }) => (
          <div key={label} className="scan-field">
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function getAssigneeName(asset) {
  return asset?.assignedTo?.name || asset?.allocation?.employeeName || null;
}

const SPECS_LABELS = {
  assetType: 'Asset type',
  status: 'Status',
  processor: 'Processor',
  ram: 'RAM',
  storage: 'Storage',
  gpu: 'GPU',
  cpuBox: 'System unit',
  serialNumber: 'Serial number',
  warranty: 'Warranty',
  locationSeat: 'Location / seat',
};

export default function SystemDetailsView({ asset, onScanAgain }) {
  if (!asset) return null;

  const assignee = getAssigneeName(asset);
  const { sections, specsSummary, timeline } = asset;
  const personFields = (sections?.person || []).filter((r) => r.label !== 'Name');

  return (
    <article className="scan-details">
      <header className="scan-details__hero">
        <div className="scan-details__hero-top">
          <div>
            <p className="scan-details__eyebrow">IT Asset</p>
            <h2 className="scan-details__id">{asset.systemId}</h2>
          </div>
          <div className="scan-details__badges">
            <Badge variant={statusVariant(asset.status)}>{asset.status}</Badge>
            <Badge variant={warrantyVariant(asset.warrantyState)}>
              Warranty {asset.warrantyState?.replace('_', ' ')}
            </Badge>
          </div>
        </div>
        <p className="scan-details__meta">
          {asset.assetType}
          {asset.primarySerialNumber ? ` · S/N ${asset.primarySerialNumber}` : ''}
        </p>
      </header>

      <section className="scan-section scan-section--featured">
        <h3 className="scan-section__title">Current assignment</h3>
        {assignee ? (
          <>
            <p className="scan-details__assignee">{assignee}</p>
            {personFields.length > 0 ? (
              <dl className="scan-fields">
                {personFields.map(({ label, value }) => (
                  <div key={label} className="scan-field">
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
          </>
        ) : (
          <p className="scan-details__empty">No employee assigned.</p>
        )}
      </section>

      <section className="scan-section">
        <h3 className="scan-section__title">System specifications</h3>
        <dl className="scan-fields">
          {Object.entries(specsSummary || {})
            .filter(([, v]) => v)
            .map(([key, value]) => (
              <div key={key} className="scan-field">
                <dt>{SPECS_LABELS[key] || key}</dt>
                <dd>{value}</dd>
              </div>
            ))}
        </dl>
        {asset.remark ? (
          <p className="scan-details__remark">
            <strong>Remarks:</strong> {asset.remark}
          </p>
        ) : null}
      </section>

      <FieldSection title="System unit" items={sections?.systemUnit} />
      <FieldSection title="Peripherals" items={sections?.peripherals} />
      <FieldSection title="Other equipment" items={sections?.other} />

      {timeline?.length > 0 ? (
        <section className="scan-section">
          <h3 className="scan-section__title">Recent activity</h3>
          <ul className="scan-timeline">
            {timeline.map((event) => (
              <li key={event.id || `${event.title}-${event.createdAt}`}>
                <span className="scan-timeline__title">{event.title}</span>
                {event.description ? (
                  <span className="scan-timeline__desc">{event.description}</span>
                ) : null}
                <time dateTime={event.createdAt}>
                  {event.createdAt
                    ? new Date(event.createdAt).toLocaleString()
                    : ''}
                </time>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <footer className="scan-details__footer">
        <button type="button" className="scan-btn scan-btn--primary" onClick={onScanAgain}>
          Scan another asset
        </button>
      </footer>
    </article>
  );
}
