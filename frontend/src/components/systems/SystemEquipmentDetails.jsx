import React from 'react';
import { getSystemEquipmentSections } from '@/utils/systemEquipmentDetails';
import { systemDetailMetaLabel } from '@/utils/systemAssignmentHistory';

function DetailGrid({ rows }) {
  if (!rows.length) {
    return <p className="system-detail-empty">—</p>;
  }
  return (
    <dl className="system-detail-dl">
      {rows.map(({ label, value }) => (
        <div key={label} className="system-detail-dl__row">
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Section({ title, rows }) {
  return (
    <section className="system-detail-section">
      <h3 className="system-detail-section__title">{title}</h3>
      <DetailGrid rows={rows} />
    </section>
  );
}

export default function SystemEquipmentDetails({ system, variant = 'default' }) {
  const { person, systemUnit, peripherals, other } = getSystemEquipmentSections(system);
  const isAssigned = Boolean(system.assignedTo?.name || system.allocation?.employeeName);
  const isModal = variant === 'modal';

  return (
    <div className={`system-equipment-details${isModal ? ' system-equipment-details--modal' : ''}`}>
      <div className="system-equipment-details__header">
        <p className="text-xs uppercase tracking-wide text-gray-500">System ID</p>
        <p className="font-mono text-xl font-bold text-[#D32F2F]">{system.systemId}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <span className="status-chip inline-flex rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-800">
            {system.status}
          </span>
          <span className="inline-flex rounded-full border border-gray-300 px-2 py-0.5 text-xs text-gray-700">
            {systemDetailMetaLabel(system.assetType)}
          </span>
        </div>
      </div>

      {!isModal ? (
        <Section
          title="Assigned person"
          rows={isAssigned ? person : [{ label: 'Assignee', value: 'Unassigned' }]}
        />
      ) : null}

      <Section title="System (CPU / laptop)" rows={systemUnit} />

      <Section title="Peripherals (monitor, keyboard, mouse, UPS)" rows={peripherals} />

      {other.length > 0 ? <Section title="Other equipment & notes" rows={other} /> : null}

      <section className="system-detail-section">
        <h3 className="system-detail-section__title">Warranty</h3>
        <DetailGrid
          rows={[
            system.warrantyExpiry
              ? {
                  label: 'Expiry',
                  value: new Date(system.warrantyExpiry).toLocaleDateString(),
                }
              : { label: 'Expiry', value: 'Not set' },
            { label: 'Registered', value: system.isWarrantyRegistered ? 'Yes' : 'No' },
          ]}
        />
      </section>
    </div>
  );
}
