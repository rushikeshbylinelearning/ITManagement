import { useState, useEffect } from 'react';
import { Modal, Button, Badge, Spinner } from '@/components/ui';
import {
  Edit,
  Download,
  QrCode,
  AlertCircle,
  Clock,
  History,
  ArrowRight,
  Calendar,
  MapPin,
  Cpu,
  ShieldCheck,
  Tag,
  FileText,
  UserCheck,
} from 'lucide-react';
import { inventoryAPI } from '@/services/api';

/**
 * Format exact date & time timestamp
 */
function formatTimestamp(dateValue) {
  if (!dateValue) return '—';
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

/**
 * Calculate exact calendar age / duration between two dates
 */
function formatExactDuration(startValue, endValue = new Date()) {
  if (!startValue) return null;
  const start = new Date(startValue);
  const end = new Date(endValue);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;

  const diffMs = Math.max(0, end.getTime() - start.getTime());
  const totalDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  let years = end.getFullYear() - start.getFullYear();
  let months = end.getMonth() - start.getMonth();
  let days = end.getDate() - start.getDate();

  if (days < 0) {
    months -= 1;
    const prevMonthEnd = new Date(end.getFullYear(), end.getMonth(), 0);
    days += prevMonthEnd.getDate();
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }

  const parts = [];
  if (years > 0) parts.push(`${years} ${years === 1 ? 'yr' : 'yrs'}`);
  if (months > 0) parts.push(`${months} ${months === 1 ? 'mo' : 'mos'}`);
  if (days > 0 || parts.length === 0) {
    parts.push(`${days} ${days === 1 ? 'day' : 'days'}`);
  }

  if (totalDays === 0) {
    const hours = Math.floor(diffMs / (1000 * 60 * 60));
    const mins = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
    if (hours > 0) {
      return {
        label: `${hours} ${hours === 1 ? 'hr' : 'hrs'}${mins > 0 ? ` ${mins}m` : ''}`,
        totalDays: 0,
        hasYearsOrMonths: false,
      };
    }
    return {
      label: mins > 0 ? `${mins} ${mins === 1 ? 'min' : 'mins'}` : 'Just now',
      totalDays: 0,
      hasYearsOrMonths: false,
    };
  }

  return {
    label: parts.join(' '),
    totalDays,
    hasYearsOrMonths: years > 0 || months > 0,
  };
}

function getItemAgeInfo(item) {
  const candidates = [
    { value: item.purchaseDate, basis: 'Purchase Date' },
    { value: item.invoiceDate, basis: 'Invoice Date' },
    { value: item.createdAt, basis: 'Added to Inventory' },
  ];

  for (const { value, basis } of candidates) {
    if (!value) continue;
    const age = formatExactDuration(value);
    if (age) {
      return {
        ...age,
        basis,
        date: new Date(value).toLocaleDateString(undefined, {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        }),
      };
    }
  }
  return null;
}

function getInitials(name) {
  if (!name) return '?';
  const parts = String(name).trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const getAllocationStatusVariant = (status) => {
  const map = {
    active: 'info',
    returned: 'default',
    replaced: 'warning',
    overdue: 'danger',
    'partial-return': 'warning',
    cancelled: 'default',
  };
  return map[status] || 'default';
};

const getTimelineDotClass = (status) => {
  switch (status) {
    case 'active':
      return 'bg-blue-500 ring-4 ring-blue-100';
    case 'overdue':
      return 'bg-red-500 ring-4 ring-red-100';
    case 'replaced':
      return 'bg-amber-500 ring-4 ring-amber-100';
    case 'returned':
      return 'bg-emerald-500 ring-4 ring-emerald-100';
    default:
      return 'bg-gray-400 ring-4 ring-gray-100';
  }
};

/**
 * Asset Detail View Modal
 */
export function AssetDetailModal({ isOpen, onClose, item, onEdit, onRefresh }) {
  const [generatingQR, setGeneratingQR] = useState(false);
  const [error, setError] = useState(null);
  const [trailLoading, setTrailLoading] = useState(false);
  const [trailError, setTrailError] = useState(null);
  const [history, setHistory] = useState([]);
  const [reassignments, setReassignments] = useState([]);

  useEffect(() => {
    if (!isOpen || !item?._id) return;
    let cancelled = false;
    setTrailLoading(true);
    setTrailError(null);

    inventoryAPI
      .checkAllocationHistory(item._id)
      .then((res) => {
        if (cancelled) return;
        setHistory(res.data?.history || []);
        setReassignments(res.data?.reassignments || []);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('Failed to load allocation trail:', err);
        setTrailError(err.response?.data?.msg || 'Failed to load assignment trail');
      })
      .finally(() => {
        if (!cancelled) setTrailLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, item?._id]);

  if (!item) return null;

  const specs = item.specifications || new Map();
  const getSpec = (key) => specs[key] || specs.get?.(key) || '';
  const ageInfo = getItemAgeInfo(item);

  const specEntries = [
    { label: 'Processor', value: getSpec('processor') },
    { label: 'GPU', value: getSpec('gpu') },
    { label: 'RAM', value: getSpec('ram') },
    { label: 'Storage', value: getSpec('storage') },
    { label: 'CPU Box', value: getSpec('cpuBox') },
    { label: 'Resolution', value: getSpec('resolution') },
    { label: 'Refresh Rate', value: getSpec('refreshRate') },
    { label: 'Connection', value: getSpec('connectionType') },
    { label: 'Bay Count', value: getSpec('bayCount') },
  ].filter((entry) => Boolean(entry.value));

  const identityFields = [
    { label: 'Sr. No.', value: item.srNo },
    { label: 'Make', value: item.brand },
    { label: 'Model', value: item.model },
    { label: 'Serial No.', value: item.serialNumber, mono: true },
    { label: 'Type', value: item.type },
    { label: 'Location', value: item.location },
    {
      label: 'Purchase Date',
      value: item.purchaseDate
        ? new Date(item.purchaseDate).toLocaleDateString(undefined, {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          })
        : null,
    },
    {
      label: 'Warranty Expiry',
      value: item.warrantyExpiry
        ? new Date(item.warrantyExpiry).toLocaleDateString(undefined, {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          })
        : null,
    },
  ].filter((f) => f.value !== undefined && f.value !== null && f.value !== '');

  const handleGenerateQR = async () => {
    setGeneratingQR(true);
    setError(null);

    try {
      await inventoryAPI.generateQR(item._id);
      onRefresh?.();
    } catch (err) {
      console.error('QR generation error:', err);
      setError(err.response?.data?.msg || 'Failed to generate QR code');
    } finally {
      setGeneratingQR(false);
    }
  };

  const handleDownloadQR = () => {
    if (!item.qrCode) return;

    const backendURL = import.meta.env.DEV
      ? 'http://localhost:5001'
      : 'https://itmanagement.bylinelms.com';

    const url = `${backendURL}${item.qrCode}`;
    const a = document.createElement('a');
    a.href = url;
    a.download = `QR-${item.bylineDeviceId || item.itemCode}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const getStatusVariant = (status) => {
    const map = {
      Available: 'success',
      Allocated: 'info',
      'Under Repair': 'warning',
      Damaged: 'danger',
      Retired: 'default',
    };
    return map[status] || 'default';
  };

  const backendURL = import.meta.env.DEV
    ? 'http://localhost:5001'
    : 'https://itmanagement.bylinelms.com';

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Asset Details" size="xl">
      {/* Header Banner */}
      <div className="rounded-xl bg-gradient-to-r from-slate-50 to-slate-100/70 border border-slate-200/80 p-4 mb-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h3 className="text-xl font-bold tracking-tight text-slate-900">
                {item.bylineDeviceId || item.itemCode}
              </h3>
              <Badge>{item.deviceType || item.category}</Badge>
              {item.assetStatus && (
                <Badge variant={getStatusVariant(item.assetStatus)}>
                  {item.assetStatus}
                </Badge>
              )}
            </div>
            {item.name && item.name !== (item.bylineDeviceId || item.itemCode) && (
              <p className="text-xs text-slate-500">{item.name}</p>
            )}
          </div>

          {ageInfo && (
            <div className="flex items-center gap-2.5 rounded-lg bg-white border border-slate-200/90 px-3.5 py-2 shadow-xs">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                <Clock className="w-4 h-4" />
              </div>
              <div>
                <div className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
                  Item Age
                </div>
                <div className="text-sm font-semibold text-slate-900 leading-tight">
                  {ageInfo.label}
                  {ageInfo.hasYearsOrMonths && (
                    <span className="ml-1 text-xs font-normal text-slate-500">
                      ({ageInfo.totalDays}d)
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-500">
                  {ageInfo.basis} · {ageInfo.date}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 md:grid-cols-[1fr_230px] gap-4 items-stretch">
        {/* Left Column - Identity & Specifications */}
        <div className="space-y-4 flex flex-col">
          {/* Identity & Location Card */}
          <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs flex-1">
            <div className="flex items-center gap-2 mb-3.5">
              <Tag className="w-3.5 h-3.5 text-slate-400" />
              <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Identity & Location
              </h4>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {identityFields.map((field) => (
                <div
                  key={field.label}
                  className="rounded-lg bg-slate-50/80 border border-slate-100 px-3 py-2"
                >
                  <div className="text-[11px] font-medium text-slate-400 mb-0.5">
                    {field.label}
                  </div>
                  <div
                    className={`text-sm font-semibold text-slate-800 break-all ${
                      field.mono ? 'font-mono text-xs pt-0.5' : ''
                    }`}
                  >
                    {field.value}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Specifications Card */}
          {specEntries.length > 0 && (
            <div className="rounded-xl border border-blue-100 bg-blue-50/30 p-4 shadow-xs">
              <div className="flex items-center gap-2 mb-3.5">
                <Cpu className="w-3.5 h-3.5 text-blue-500" />
                <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Specifications
                </h4>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {specEntries.map((spec) => (
                  <div
                    key={spec.label}
                    className="rounded-lg bg-white/90 border border-blue-100/80 px-3 py-2"
                  >
                    <div className="text-[11px] font-medium text-slate-400 mb-0.5">
                      {spec.label}
                    </div>
                    <div className="text-sm font-semibold text-slate-800">
                      {spec.value}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Column - QR Code Card */}
        <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs flex flex-col justify-between">
          <div className="flex items-center gap-2 mb-3">
            <QrCode className="w-3.5 h-3.5 text-slate-400" />
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              QR Code
            </h4>
          </div>

          {item.qrCode ? (
            <div className="space-y-3 flex-1 flex flex-col justify-between">
              <div className="flex justify-center py-1">
                <img
                  src={`${backendURL}${item.qrCode}`}
                  alt="QR Code"
                  className="w-40 h-40 border border-slate-200 rounded-lg p-1 bg-white"
                />
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleDownloadQR}
                  icon={<Download className="w-3.5 h-3.5" />}
                  className="flex-1"
                >
                  Save
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleGenerateQR}
                  disabled={generatingQR}
                  icon={generatingQR ? <Spinner size="sm" /> : <QrCode className="w-3.5 h-3.5" />}
                  className="flex-1"
                >
                  Refresh
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-4 px-2">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-400 mb-3">
                <QrCode className="w-6 h-6" />
              </div>
              <p className="text-xs text-slate-500 mb-3">No QR code yet</p>
              <Button
                size="sm"
                onClick={handleGenerateQR}
                disabled={generatingQR || !item.bylineDeviceId}
                icon={generatingQR ? <Spinner size="sm" /> : <QrCode className="w-3.5 h-3.5" />}
              >
                Generate QR
              </Button>
              {!item.bylineDeviceId && (
                <p className="text-[11px] text-slate-400 mt-2">
                  Requires Byline Device ID
                </p>
              )}
            </div>
          )}

          {error && (
            <div className="bg-red-50 p-2.5 rounded-lg flex items-start gap-2 mt-3">
              <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
              <p className="text-xs text-red-800">{error}</p>
            </div>
          )}
        </div>
      </div>

      {/* Assignment Trail Section - Full Width */}
      <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs mt-4">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-slate-500" />
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Assignment Trail
            </h4>
          </div>
          {!trailLoading && (
            <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
              {history.length} {history.length === 1 ? 'record' : 'records'}
            </span>
          )}
        </div>

        {trailLoading ? (
          <div className="flex items-center justify-center py-8 gap-2 text-sm text-slate-500">
            <Spinner size="sm" />
            Loading assignment trail...
          </div>
        ) : trailError ? (
          <div className="bg-red-50 p-3 rounded-lg flex items-center gap-2 text-sm text-red-800">
            <AlertCircle className="w-4 h-4 flex-shrink-0 text-red-600" />
            {trailError}
          </div>
        ) : history.length === 0 && reassignments.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/50 py-6 text-center">
            <p className="text-sm text-slate-500">
              No assignment history recorded for this item yet.
            </p>
          </div>
        ) : (
          <div className="relative space-y-3.5 max-h-80 overflow-y-auto pr-1 pl-5">
            {/* Vertical timeline rail */}
            <div className="absolute left-[7px] top-3 bottom-3 w-px bg-slate-200" />

            {history.map((entry, idx) => {
              const duration = formatExactDuration(
                entry.allocationDate,
                entry.actualReturnDate || new Date()
              );
              const isActive = entry.status === 'active' || entry.status === 'overdue';

              return (
                <div key={entry._id || idx} className="relative">
                  {/* Timeline node */}
                  <span
                    className={`absolute -left-[18px] top-4 h-2.5 w-2.5 rounded-full ${getTimelineDotClass(
                      entry.status
                    )}`}
                  />

                  <div
                    className={`rounded-xl border p-3.5 transition-colors ${
                      isActive
                        ? 'border-blue-200/90 bg-blue-50/30'
                        : 'border-slate-200/80 bg-slate-50/40'
                    }`}
                  >
                    {/* Top row: Employee & Status */}
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                      <div className="flex items-center gap-2.5">
                        <div
                          className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold flex-shrink-0 ${
                            isActive
                              ? 'bg-blue-600 text-white'
                              : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {getInitials(entry.allocatedToName)}
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-semibold text-slate-900">
                              {entry.allocatedToName}
                            </span>
                            {entry.employeeCode && (
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-600">
                                {entry.employeeCode}
                              </span>
                            )}
                          </div>
                          {entry.department && (
                            <div className="text-[11px] text-slate-500">
                              {entry.department}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {entry.allocationId && (
                          <span className="font-mono text-[11px] text-slate-400">
                            {entry.allocationId}
                          </span>
                        )}
                        <Badge variant={getAllocationStatusVariant(entry.status)}>
                          {entry.status}
                        </Badge>
                      </div>
                    </div>

                    {/* Middle row: Timestamps & Duration */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 rounded-lg bg-white/80 border border-slate-200/60 p-2.5 text-xs">
                      <div>
                        <div className="flex items-center gap-1 text-[11px] text-slate-400 mb-0.5">
                          <Calendar className="w-3 h-3" />
                          Assigned
                        </div>
                        <div className="font-medium text-slate-800">
                          {formatTimestamp(entry.allocationDate)}
                        </div>
                      </div>

                      <div>
                        <div className="flex items-center gap-1 text-[11px] text-slate-400 mb-0.5">
                          <Calendar className="w-3 h-3" />
                          {entry.status === 'replaced' ? 'Replaced' : 'Returned'}
                        </div>
                        <div className="font-medium text-slate-800">
                          {entry.actualReturnDate ? (
                            formatTimestamp(entry.actualReturnDate)
                          ) : isActive ? (
                            <span className="text-blue-600">Currently assigned</span>
                          ) : (
                            '—'
                          )}
                        </div>
                      </div>

                      <div>
                        <div className="flex items-center gap-1 text-[11px] text-slate-400 mb-0.5">
                          <Clock className="w-3 h-3" />
                          Duration
                        </div>
                        <div className="font-medium text-slate-800">
                          {duration ? (
                            <>
                              {duration.label}
                              {isActive && (
                                <span className="ml-1 text-[11px] font-normal text-slate-400">
                                  (ongoing)
                                </span>
                              )}
                            </>
                          ) : (
                            '—'
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Bottom metadata */}
                    {(entry.createdBy?.name ||
                      entry.returnedBy?.name ||
                      entry.condition?.atAllocation ||
                      entry.condition?.atReturn ||
                      entry.purpose ||
                      entry.returnNotes ||
                      entry.notes) && (
                      <div className="mt-2.5 pt-2.5 border-t border-slate-200/60 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-xs text-slate-600">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          {entry.createdBy?.name && (
                            <span className="inline-flex items-center gap-1">
                              <UserCheck className="w-3.5 h-3.5 text-slate-400" />
                              <span className="text-slate-400">By:</span>{' '}
                              <span className="font-medium text-slate-700">
                                {entry.createdBy.name}
                              </span>
                            </span>
                          )}
                          {entry.returnedBy?.name && (
                            <span>
                              <span className="text-slate-400">Returned by:</span>{' '}
                              <span className="font-medium text-slate-700">
                                {entry.returnedBy.name}
                              </span>
                            </span>
                          )}
                          {(entry.condition?.atAllocation || entry.condition?.atReturn) && (
                            <span className="inline-flex items-center gap-1">
                              <ShieldCheck className="w-3.5 h-3.5 text-slate-400" />
                              {entry.condition?.atAllocation && (
                                <span className="capitalize">
                                  Out: <strong>{entry.condition.atAllocation}</strong>
                                </span>
                              )}
                              {entry.condition?.atAllocation && entry.condition?.atReturn && ' · '}
                              {entry.condition?.atReturn && (
                                <span className="capitalize">
                                  In: <strong>{entry.condition.atReturn}</strong>
                                </span>
                              )}
                            </span>
                          )}
                        </div>

                        {(entry.purpose || entry.notes || entry.returnNotes) && (
                          <div className="w-full space-y-0.5 text-[11px] text-slate-500 pt-1">
                            {entry.purpose && (
                              <div>
                                <span className="font-medium text-slate-600">Purpose:</span>{' '}
                                {entry.purpose}
                              </div>
                            )}
                            {entry.notes && (
                              <div>
                                <span className="font-medium text-slate-600">Notes:</span>{' '}
                                {entry.notes}
                              </div>
                            )}
                            {entry.returnNotes && (
                              <div>
                                <span className="font-medium text-slate-600">Return notes:</span>{' '}
                                {entry.returnNotes}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {reassignments.length > 0 && (
              <div className="pt-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  Direct Reassignments
                </p>
                <div className="space-y-2">
                  {reassignments.map((tx) => (
                    <div
                      key={tx._id}
                      className="rounded-lg border border-slate-200/80 bg-slate-50 px-3 py-2 text-xs text-slate-700 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-1.5 font-medium">
                        <span>{tx.fromName}</span>
                        <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                        <span>{tx.toName}</span>
                        {tx.performedBy?.name && (
                          <span className="font-normal text-slate-500">
                            (by {tx.performedBy.name})
                          </span>
                        )}
                      </div>
                      <span className="text-slate-500">
                        {formatTimestamp(tx.timestamp)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Notes Section - Full Width */}
      {item.notes && (
        <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs mt-4">
          <div className="flex items-center gap-2 mb-2">
            <FileText className="w-3.5 h-3.5 text-slate-400" />
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Notes
            </h4>
          </div>
          <p className="text-sm text-slate-700">{item.notes}</p>
        </div>
      )}

      {/* Footer Actions */}
      <div className="flex justify-end gap-2 pt-5 border-t border-slate-200 mt-5">
        <Button variant="outline" onClick={onClose}>
          Close
        </Button>
        {onEdit && (
          <Button
            onClick={() => {
              onClose();
              onEdit(item);
            }}
            icon={<Edit className="w-4 h-4" />}
          >
            Edit Asset
          </Button>
        )}
      </div>
    </Modal>
  );
}
