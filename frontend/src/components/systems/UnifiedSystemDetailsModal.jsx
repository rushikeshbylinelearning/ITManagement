import React, { useMemo } from 'react';

import {

  X, Monitor, Laptop, Cpu, QrCode, Pencil, Wrench, History, User,

} from 'lucide-react';

import Modal from '@/components/ui/Modal';

import Spinner from '@/components/ui/Spinner';

import SystemTimeline from '@/components/systems/SystemTimeline';

import AssignmentHistory from '@/components/systems/AssignmentHistory';

import SystemEquipmentDetails from '@/components/systems/SystemEquipmentDetails';

import { getSystemEquipmentSections } from '@/utils/systemEquipmentDetails';

import Badge, { statusToBadgeVariant, warrantyToBadgeVariant } from '@/components/systems/unified-modal/Badge';

import InfoField from '@/components/systems/unified-modal/InfoField';

import SectionCard, { SectionCardTitle } from '@/components/systems/unified-modal/SectionCard';

import {

  formatLocationSeat,

  formatWarrantyDate,

} from './systemViewModalUtils';

import './UnifiedSystemDetailsModal.css';



function AssetIcon({ assetType }) {

  const cls = 'h-6 w-6';

  if (assetType === 'Laptop') return <Laptop className={cls} aria-hidden />;

  if (assetType === 'Desktop') return <Cpu className={cls} aria-hidden />;

  return <Monitor className={cls} aria-hidden />;

}



function getAssigneeInitials(name) {

  if (!name) return '?';

  const parts = String(name).trim().split(/\s+/);

  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();

  return parts[0].slice(0, 2).toUpperCase();

}



function CurrentAssignmentCard({ system }) {

  const { person } = useMemo(() => getSystemEquipmentSections(system), [system]);

  const displayName = system?.assignedTo?.name || system?.allocation?.employeeName;

  const isAssigned = Boolean(displayName);

  const roleRow = person.find((r) => r.label === 'Role');

  const otherFields = person.filter((r) => !['Name', 'Role'].includes(r.label));



  if (!isAssigned) {

    return (

      <SectionCard featured labelledBy="unified-current-heading">

        <SectionCardTitle id="unified-current-heading">Current assignment</SectionCardTitle>

        <p className="unified-system-modal__unassigned">No employee is assigned to this system.</p>

      </SectionCard>

    );

  }



  return (

    <SectionCard featured labelledBy="unified-current-heading">

      <SectionCardTitle id="unified-current-heading">Current assignment</SectionCardTitle>

      <div className="unified-system-modal__assignee-hero">

        <div className="unified-system-modal__assignee-avatar" aria-hidden>

          {getAssigneeInitials(displayName)}

        </div>

        <div className="unified-system-modal__assignee-name-wrap">

          <h3 className="unified-system-modal__assignee-name">{displayName}</h3>

          {roleRow?.value ? (

            <p className="unified-system-modal__assignee-role">{roleRow.value}</p>

          ) : null}

        </div>

        <Badge variant="assigned">Active</Badge>

      </div>

      <div className="unified-system-modal__info-grid">

        {otherFields.map(({ label, value }) => (

          <InfoField

            key={label}

            label={label}

            value={value}

            mono={label === 'Employee ID'}

            truncate={label === 'Email'}

          />

        ))}

      </div>

    </SectionCard>

  );

}



function SystemSpecsCard({ system, warrantyDate }) {

  const specs = system?.specifications || {};



  return (

    <SectionCard labelledBy="unified-specs-heading">

      <SectionCardTitle id="unified-specs-heading">System specifications</SectionCardTitle>

      <div className="unified-system-modal__spec-grid">

        <InfoField label="Asset type" value={system?.assetType} />

        <InfoField label="Status" value={system?.status} />

        <InfoField label="Processor" value={specs.processor} />

        <InfoField label="RAM" value={specs.ram} />

        <InfoField label="Storage" value={specs.storage} />

        <InfoField label="GPU" value={specs.gpu} />

        <InfoField label="Serial number" value={system?.primarySerialNumber} mono />

        <InfoField label="Warranty" value={warrantyDate || 'Not set'} />

        {specs.cpuBox ? <InfoField label="System unit" value={specs.cpuBox} /> : null}

        {formatLocationSeat(system?.location, system?.seatNo) ? (

          <InfoField label="Location / seat" value={formatLocationSeat(system.location, system.seatNo)} />

        ) : null}

      </div>

      {system?.remark ? (

        <p className="unified-system-modal__remark">

          <span className="unified-system-modal__remark-label">Remarks</span>

          {system.remark}

        </p>

      ) : null}

    </SectionCard>

  );

}



function ToolbarIcon({ children }) {
  return <span className="unified-system-modal__btn-icon" aria-hidden>{children}</span>;
}

function ActionButtons({ onEdit, onQr, onLogChange, onManageHistory, isAdmin, className = '' }) {
  return (
    <div
      className={`unified-system-modal__toolbar ${className}`.trim()}
      role="group"
      aria-label="Asset actions"
    >
      <div className="unified-system-modal__toolbar-group">
        <button type="button" className="unified-system-modal__btn" onClick={onEdit}>
          <ToolbarIcon><Pencil className="unified-system-modal__btn-svg" /></ToolbarIcon>
          <span className="unified-system-modal__btn-label">Edit</span>
        </button>
        <button type="button" className="unified-system-modal__btn" onClick={onQr}>
          <ToolbarIcon><QrCode className="unified-system-modal__btn-svg" /></ToolbarIcon>
          <span className="unified-system-modal__btn-label">QR</span>
        </button>
        {isAdmin && onManageHistory ? (
          <button type="button" className="unified-system-modal__btn" onClick={onManageHistory}>
            <ToolbarIcon><History className="unified-system-modal__btn-svg" /></ToolbarIcon>
            <span className="unified-system-modal__btn-label">History</span>
          </button>
        ) : null}
      </div>
      <button
        type="button"
        className="unified-system-modal__btn unified-system-modal__btn--primary"
        onClick={onLogChange}
      >
        <ToolbarIcon><Wrench className="unified-system-modal__btn-svg" /></ToolbarIcon>
        <span className="unified-system-modal__btn-label">Log change</span>
      </button>
    </div>
  );
}



function UnifiedModalHeader({

  system,

  warranty,

  onClose,

  onQr,

  onEdit,

  onLogChange,

  onManageHistory,

  isAdmin,

}) {

  const locationSeat = formatLocationSeat(system.location, system.seatNo);

  const assigneeName = system.assignedTo?.name || 'Unassigned';



  return (

    <header className="unified-system-modal__header">

      <div className="unified-system-modal__header-main">

        <div className="unified-system-modal__avatar" aria-hidden>

          <AssetIcon assetType={system.assetType} />

        </div>

        <div className="unified-system-modal__title-block">

          <h2 id="unified-system-modal-title" className="unified-system-modal__system-id">

            {system.systemId}

          </h2>

          <div className="unified-system-modal__meta-group">

            <p className="unified-system-modal__subtitle">

              <span>{system.assetType || 'Workstation'}</span>

              {system.primarySerialNumber ? (

                <>

                  <span className="unified-system-modal__meta-sep" aria-hidden>·</span>

                  <span className="unified-system-modal__meta-mono">{system.primarySerialNumber}</span>

                </>

              ) : null}

              {locationSeat ? (

                <>

                  <span className="unified-system-modal__meta-sep" aria-hidden>·</span>

                  <span>{locationSeat}</span>

                </>

              ) : null}

            </p>

            <p className="unified-system-modal__assignee-line">

              Current assignee{' '}

              <strong>{assigneeName}</strong>

            </p>

          </div>

          <div className="unified-system-modal__badges">

            <Badge variant={statusToBadgeVariant(system.status)}>{system.status}</Badge>

            {warranty ? (

              <Badge variant={warrantyToBadgeVariant(warranty.color)}>{warranty.label}</Badge>

            ) : null}

            {system.department ? (

              <Badge variant="dept">{system.department}</Badge>

            ) : null}

            <Badge variant="asset">{system.assetType}</Badge>

          </div>

          <ActionButtons

            className="unified-system-modal__mobile-actions"

            onEdit={onEdit}

            onQr={onQr}

            onLogChange={onLogChange}

            onManageHistory={onManageHistory}

            isAdmin={isAdmin}

          />

        </div>

      </div>

      <div className="unified-system-modal__header-actions unified-system-modal__header-actions--desktop">
        <ActionButtons
          onEdit={onEdit}
          onQr={onQr}
          onLogChange={onLogChange}
          onManageHistory={onManageHistory}
          isAdmin={isAdmin}
        />
        <button
          type="button"
          className="unified-system-modal__close"
          onClick={onClose}
          aria-label="Close dialog"
        >
          <X className="unified-system-modal__close-icon" />
        </button>
      </div>

    </header>

  );

}



function UnifiedModalFooter({ onClose, onManageHistory, isAdmin }) {

  return (

    <footer className="unified-system-modal__footer">

      <p className="unified-system-modal__footer-hint">

        <User className="unified-system-modal__footer-icon" aria-hidden />

        Asset intelligence · assignment and lifecycle history

      </p>

      <div className="unified-system-modal__footer-actions">

        {isAdmin && onManageHistory ? (
          <button type="button" className="unified-system-modal__btn" onClick={onManageHistory}>
            <ToolbarIcon><History className="unified-system-modal__btn-svg" /></ToolbarIcon>
            <span className="unified-system-modal__btn-label">Manage history</span>
          </button>
        ) : null}
        <button type="button" className="unified-system-modal__btn" onClick={onClose}>
          Close
        </button>

      </div>

    </footer>

  );

}



export default function UnifiedSystemDetailsModal({

  open,

  loading,

  system,

  warranty,

  timeline = [],

  timelineLoading = false,

  isAdmin = false,

  onClose,

  onQr,

  onEdit,

  onLogChange,

  onManageHistory,

  overlayClassName = 'app-modal-overlay--unified',

}) {

  const warrantyDate = system ? formatWarrantyDate(system.warrantyExpiry) : null;



  return (

    <Modal

      open={open}

      onClose={onClose}

      overlayClassName={overlayClassName}

      dialogClassName="app-modal-dialog--unified-system"

      ariaLabelledBy={system ? 'unified-system-modal-title' : undefined}

      footer={system && !loading ? (

        <UnifiedModalFooter

          onClose={onClose}

          onManageHistory={onManageHistory}

          isAdmin={isAdmin}

        />

      ) : null}

    >

      {loading ? (

        <div className="unified-system-modal unified-system-modal__loading">

          <Spinner className="h-10 w-10" />

        </div>

      ) : system ? (

        <div className="unified-system-modal">

          <UnifiedModalHeader

            system={system}

            warranty={warranty}

            onClose={onClose}

            onQr={onQr}

            onEdit={onEdit}

            onLogChange={onLogChange}

            onManageHistory={onManageHistory}

            isAdmin={isAdmin}

          />



          <div className="unified-system-modal__body">

            <aside className="unified-system-modal__sidebar" aria-label="Assignment and lifecycle history">

              <div className="unified-system-modal__sidebar-scroll">

                <section className="unified-system-modal__sidebar-section" aria-labelledby="usm-history-title">

                  <div className="unified-system-modal__sidebar-head">

                    <h3 id="usm-history-title" className="unified-system-modal__sidebar-title">

                      Assignment history

                    </h3>

                    <p className="unified-system-modal__sidebar-hint">

                      Past and current assignees

                    </p>

                    <div className="unified-system-modal__legend" role="list" aria-label="History legend">

                      <span className="unified-system-modal__legend-item unified-system-modal__legend-item--current" role="listitem">Current</span>

                      <span className="unified-system-modal__legend-item unified-system-modal__legend-item--replaced" role="listitem">Replaced</span>

                      <span className="unified-system-modal__legend-item unified-system-modal__legend-item--manual" role="listitem">Manual</span>

                    </div>

                  </div>

                  <AssignmentHistory

                    events={timeline}

                    system={system}

                    loading={timelineLoading}

                    variant="premium"

                  />

                </section>



                <section

                  className="unified-system-modal__sidebar-section unified-system-modal__sidebar-section--timeline"

                  aria-labelledby="usm-timeline-title"

                >

                  <div className="unified-system-modal__sidebar-head">

                    <h3 id="usm-timeline-title" className="unified-system-modal__sidebar-title">

                      Lifecycle timeline

                    </h3>

                    <p className="unified-system-modal__sidebar-hint">

                      Audit trail and system events

                    </p>

                  </div>

                  <SystemTimeline events={timeline} loading={timelineLoading} compact premium />

                </section>

              </div>

            </aside>



            <main className="unified-system-modal__main">

              <CurrentAssignmentCard system={system} />

              <SystemSpecsCard system={system} warrantyDate={warrantyDate} />

              <SectionCard className="unified-system-modal__equipment-wrap" labelledBy="unified-equipment-heading">

                <SectionCardTitle id="unified-equipment-heading">Equipment &amp; allocation</SectionCardTitle>

                <SystemEquipmentDetails system={system} variant="modal" />

              </SectionCard>

            </main>

          </div>

        </div>

      ) : null}

    </Modal>

  );

}

