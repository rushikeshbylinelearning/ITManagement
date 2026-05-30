import React from 'react';

const VARIANT_CLASS = {
  default: 'unified-badge--default',
  assigned: 'unified-badge--assigned',
  available: 'unified-badge--available',
  dept: 'unified-badge--dept',
  asset: 'unified-badge--asset',
  warning: 'unified-badge--warning',
  danger: 'unified-badge--danger',
  info: 'unified-badge--info',
};

export default function Badge({ children, variant = 'default', className = '' }) {
  const variantClass = VARIANT_CLASS[variant] || VARIANT_CLASS.default;
  return (
    <span className={`unified-badge ${variantClass} ${className}`.trim()}>
      {children}
    </span>
  );
}

export function statusToBadgeVariant(status) {
  if (status === 'Assigned') return 'assigned';
  if (status === 'Available') return 'available';
  return 'default';
}

export function warrantyToBadgeVariant(color) {
  if (color === 'error') return 'danger';
  if (color === 'warning') return 'warning';
  if (color === 'success' || color === 'primary') return 'available';
  return 'dept';
}
