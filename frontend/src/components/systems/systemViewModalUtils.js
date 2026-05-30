export const STATUS_CHIP_CLASS = {
  Available: 'system-card__chip--available',
  Assigned: 'system-card__chip--assigned',
  Repair: 'system-card__chip--repair',
  Damaged: 'system-card__chip--damaged',
  Retired: 'system-card__chip--retired',
  Scrapped: 'system-card__chip--scrapped',
};

export const WARRANTY_CHIP_CLASS = {
  success: 'system-card__chip--warranty-active',
  primary: 'system-card__chip--warranty-active',
  warning: 'system-card__chip--warranty-warning',
  error: 'system-card__chip--warranty-expired',
  default: 'system-card__chip--warranty-unknown',
};

export function statusChipClass(status) {
  return STATUS_CHIP_CLASS[status] || 'system-card__chip--retired';
}

export function assetTypeLabel(assetType) {
  return assetType || 'Workstation';
}

export function formatLocationSeat(location, seatNo) {
  const parts = [location, seatNo].filter(Boolean);
  return parts.length ? parts.join(' · ') : null;
}

export function formatWarrantyDate(warrantyExpiry) {
  if (!warrantyExpiry) return null;
  return new Date(warrantyExpiry).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}
