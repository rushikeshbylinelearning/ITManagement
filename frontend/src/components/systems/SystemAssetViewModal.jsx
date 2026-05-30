import React from 'react';
import {
  X, Monitor, Laptop, Cpu, QrCode, History, Pencil, Wrench,
} from 'lucide-react';
import Modal from '@/components/ui/Modal';
import Spinner from '@/components/ui/Spinner';
import {
  statusChipClass,
  assetTypeLabel,
  formatLocationSeat,
  formatWarrantyDate,
  WARRANTY_CHIP_CLASS,
} from './systemViewModalUtils';
import './SystemAssetViewModal.css';

function AssetIcon({ assetType }) {
  const cls = 'h-7 w-7';
  if (assetType === 'Laptop') return <Laptop className={cls} aria-hidden />;
  if (assetType === 'Desktop') return <Cpu className={cls} aria-hidden />;
  return <Monitor className={cls} aria-hidden />;
}

function OverviewCell({ label, value, large }) {
  return (
    <div className="asset-view-overview__cell">
      <span className="asset-view-overview__label">{label}</span>
      <span className={`asset-view-overview__value${large ? '' : ' asset-view-overview__value--status'}`}>
        {value || '—'}
      </span>
    </div>
  );
}

function AssetViewModalHeader({ system, warranty, onClose }) {
  const locationSeat = formatLocationSeat(system.location, system.seatNo);
  const serial = system.primarySerialNumber;

  return (
    <header className="asset-view-modal__header">
      <div className="asset-view-modal__avatar" aria-hidden>
        <AssetIcon assetType={system.assetType} />
      </div>
      <div className="asset-view-modal__identity">
        <div className="asset-view-modal__title-row">
          <div>
            <h2 id="asset-view-modal-title" className="asset-view-modal__system-id">
              {system.systemId}
            </h2>
            <p className="asset-view-modal__subtitle">
              <span>{assetTypeLabel(system.assetType)}</span>
              <span className="asset-view-modal__subtitle-sep" aria-hidden>•</span>
              <span>{system.status}</span>
            </p>
          </div>
          <button
            type="button"
            className="asset-view-modal__close"
            onClick={onClose}
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="asset-view-modal__badges">
          <span className={`system-card__chip ${statusChipClass(system.status)}`}>
            {system.status}
          </span>
          {warranty ? (
            <span
              className={`system-card__chip ${WARRANTY_CHIP_CLASS[warranty.color] || WARRANTY_CHIP_CLASS.default}`}
            >
              {warranty.label}
            </span>
          ) : null}
          {system.department ? (
            <span className="asset-view-modal__dept-badge">{system.department}</span>
          ) : null}
        </div>
        {(serial || locationSeat) ? (
          <div className="asset-view-modal__meta-row">
            {serial ? (
              <div className="asset-view-modal__meta-item">
                <span className="asset-view-modal__meta-label">Serial</span>
                <span className="asset-view-modal__meta-value">{serial}</span>
              </div>
            ) : null}
            {locationSeat ? (
              <div className="asset-view-modal__meta-item">
                <span className="asset-view-modal__meta-label">Location</span>
                <span className="asset-view-modal__meta-value">{locationSeat}</span>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </header>
  );
}

function AssetViewOverview({ system }) {
  return (
    <section aria-labelledby="asset-overview-heading">
      <h3 id="asset-overview-heading" className="asset-view-modal__section-title">
        At a glance
      </h3>
      <div className="asset-view-overview">
        <OverviewCell
          label="Assigned to"
          value={system.assignedTo?.name || 'Unassigned'}
          large
        />
        <OverviewCell label="Department" value={system.department} large />
        <OverviewCell label="Asset type" value={system.assetType} large />
        <OverviewCell label="Status" value={system.status} />
      </div>
    </section>
  );
}

function SpecField({ label, value, mono }) {
  return (
    <div className="asset-view-specs__field">
      <span className="asset-view-specs__label">{label}</span>
      <span className={`asset-view-specs__value${mono ? ' asset-view-specs__value--mono' : ''}`}>
        {value || '—'}
      </span>
    </div>
  );
}

function AssetViewSpecs({ system, warrantyDate }) {
  const specs = system.specifications || {};
  const gpu = specs.gpu;

  return (
    <section aria-labelledby="asset-specs-heading">
      <h3 id="asset-specs-heading" className="asset-view-modal__section-title">
        Technical specifications
      </h3>
      <div className="asset-view-specs">
        <div className="asset-view-specs__grid">
          <SpecField label="Processor" value={specs.processor} />
          <SpecField label="RAM" value={specs.ram} />
          <SpecField label="Storage" value={specs.storage} />
          <SpecField label="Serial number" value={system.primarySerialNumber} mono />
          <SpecField label="Warranty" value={warrantyDate || 'Not set'} />
          {gpu ? <SpecField label="Graphics (GPU)" value={gpu} /> : null}
          {specs.cpuBox ? <SpecField label="System unit" value={specs.cpuBox} /> : null}
        </div>
      </div>
    </section>
  );
}

function AssetViewModalFooter({
  onClose,
  onQr,
  onTimeline,
  onEdit,
  onLogChange,
}) {
  return (
    <div className="asset-view-footer">
      <div className="asset-view-footer__secondary">
        <button type="button" className="asset-view-footer__btn" onClick={onClose}>
          Close
        </button>
        <button type="button" className="asset-view-footer__btn" onClick={onQr}>
          <QrCode className="h-4 w-4 shrink-0" aria-hidden />
          QR
        </button>
        <button type="button" className="asset-view-footer__btn" onClick={onTimeline}>
          <History className="h-4 w-4 shrink-0" aria-hidden />
          Timeline
        </button>
        <button type="button" className="asset-view-footer__btn" onClick={onEdit}>
          <Pencil className="h-4 w-4 shrink-0" aria-hidden />
          Edit
        </button>
      </div>
      <button
        type="button"
        className="asset-view-footer__btn asset-view-footer__btn--primary"
        onClick={onLogChange}
      >
        <Wrench className="h-4 w-4 shrink-0" aria-hidden />
        Log Change
      </button>
    </div>
  );
}

export default function SystemAssetViewModal({
  open,
  loading,
  system,
  warranty,
  onClose,
  onQr,
  onTimeline,
  onEdit,
  onLogChange,
  onOpenDedicatedPage,
}) {
  const warrantyDate = system ? formatWarrantyDate(system.warrantyExpiry) : null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      wide
      dialogClassName="app-modal-dialog--asset-view"
      ariaLabelledBy={system ? 'asset-view-modal-title' : undefined}
      footer={system && !loading ? (
        <AssetViewModalFooter
          onClose={onClose}
          onQr={onQr}
          onTimeline={onTimeline}
          onEdit={onEdit}
          onLogChange={onLogChange}
        />
      ) : null}
    >
      {loading ? (
        <div className="flex justify-center py-12">
          <Spinner className="h-9 w-9" />
        </div>
      ) : system ? (
        <div className="asset-view-modal">
          <AssetViewModalHeader system={system} warranty={warranty} onClose={onClose} />
          <div className="asset-view-modal__body">
            <AssetViewOverview system={system} />
            <AssetViewSpecs system={system} warrantyDate={warrantyDate} />
            {system.remark ? (
              <p className="asset-view-modal__remark">
                <span className="asset-view-modal__remark-label">Remarks</span>
                {system.remark}
              </p>
            ) : null}
            {onOpenDedicatedPage ? (
              <button type="button" className="asset-view-modal__link" onClick={onOpenDedicatedPage}>
                Open dedicated page →
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </Modal>
  );
}
