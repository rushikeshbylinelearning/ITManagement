import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Button,
  Badge,
  EmptyState,
} from '@/components/ui';
import {
  Package,
  Users,
  AlertCircle,
  CheckCircle2,
  Clock,
  Activity,
  Monitor,
  Cpu,
  ArrowLeftRight,
  ArrowRight,
  Keyboard,
  Mouse,
  Headphones,
  Cable,
  RefreshCw,
  Laptop,
  Smartphone,
  HardDrive,
  Tablet,
  CalendarDays,
} from 'lucide-react';
import { dashboardAPI } from '@/services/api';
import { useAuth } from '@/contexts/AuthContext';

const accents = {
  primary: { bar: 'bg-primary-500', icon: 'bg-primary-100 text-primary-700' },
  success: { bar: 'bg-success-500', icon: 'bg-success-100 text-success-700' },
  warning: { bar: 'bg-warning-500', icon: 'bg-warning-100 text-warning-700' },
  info: { bar: 'bg-info-500', icon: 'bg-info-100 text-info-700' },
  danger: { bar: 'bg-danger-500', icon: 'bg-danger-100 text-danger-700' },
};

const deviceTypeMap = {
  keyboard: { icon: Keyboard, label: 'Keyboards' },
  keyboards: { icon: Keyboard, label: 'Keyboards' },
  mouse: { icon: Mouse, label: 'Mice' },
  mice: { icon: Mouse, label: 'Mice' },
  monitor: { icon: Monitor, label: 'Monitors' },
  monitors: { icon: Monitor, label: 'Monitors' },
  headphone: { icon: Headphones, label: 'Headsets' },
  headphones: { icon: Headphones, label: 'Headsets' },
  headset: { icon: Headphones, label: 'Headsets' },
  headsets: { icon: Headphones, label: 'Headsets' },
  cable: { icon: Cable, label: 'Cables' },
  cables: { icon: Cable, label: 'Cables' },
  cpu: { icon: Cpu, label: 'CPUs' },
  laptop: { icon: Laptop, label: 'Laptops' },
  'mobile phone': { icon: Smartphone, label: 'Mobile Phones' },
  'all in one pc': { icon: Monitor, label: 'All-in-One PCs' },
  'mac mini': { icon: Cpu, label: 'Mac Mini' },
  nas: { icon: HardDrive, label: 'NAS' },
  'pen tab': { icon: Tablet, label: 'Pen Tabs' },
};

const itemTypeLabels = {
  asset: 'Asset',
  system: 'System',
  inventory: 'Inventory',
  'hr-inventory': 'HR Inventory',
  workstation: 'Workstation',
};

const formatCount = (value) => Number(value || 0).toLocaleString('en-US');

const formatDate = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

const formatTime = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
};

const titleCase = (value) => {
  if (!value) return '—';
  return String(value)
    .replace(/[-_]/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
};

const statusVariant = (status) => {
  switch (status) {
    case 'active':
      return 'success';
    case 'pending':
      return 'warning';
    case 'returned':
      return 'info';
    case 'overdue':
      return 'danger';
    case 'transferred':
      return 'primary';
    case 'partial-return':
      return 'warning';
    default:
      return 'gray';
  }
};

const getAllocationBadge = (allocation) => {
  if (allocation.approvalStatus === 'pending') {
    return { label: 'Pending', variant: 'warning' };
  }
  const status = allocation.status || 'unknown';
  return { label: titleCase(status), variant: statusVariant(status) };
};

const getItemPresentation = (allocation) => {
  const primary =
    allocation.itemCode ||
    allocation.item?.bylineDeviceId ||
    allocation.item?.systemId ||
    allocation.item?.assetTag ||
    allocation.itemName ||
    allocation.allocationId ||
    'Allocation';
  const secondary =
    allocation.itemName && allocation.itemName !== primary ? allocation.itemName : '';
  return { primary, secondary };
};

const getAssignee = (allocation) => {
  const name =
    allocation.allocatedTo?.name ||
    allocation.allocatedTo?.fullName ||
    allocation.allocatedToName ||
    'Unknown';
  const referenceCode = allocation.allocatedTo?.referenceCode;
  return { name, referenceCode };
};

const getItemKind = (allocation) => {
  const specific = allocation.item?.deviceType || allocation.item?.category;
  if (specific) return titleCase(specific);
  return itemTypeLabels[allocation.itemType] || titleCase(allocation.itemType);
};

function buildInventoryCards(breakdown) {
  const grouped = new Map();

  Object.entries(breakdown || {}).forEach(([key, count]) => {
    const mapped = deviceTypeMap[key.toLowerCase()];
    const title = mapped?.label || titleCase(key);
    const icon = mapped?.icon || Package;
    const amount = Number(count) || 0;
    const existing = grouped.get(title);
    if (existing) {
      existing.value += amount;
    } else {
      grouped.set(title, { title, value: amount, icon });
    }
  });

  return Array.from(grouped.values()).sort((a, b) => b.value - a.value || a.title.localeCompare(b.title));
}

function HeaderIconButton({ label, onClick, disabled, children }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-surface-border bg-surface text-charcoal-600 transition hover:border-charcoal-300 hover:bg-surface-muted hover:text-charcoal-800 disabled:cursor-not-allowed disabled:opacity-50"
    >
      {children}
    </button>
  );
}

function DashboardHeader({ name, updatedLabel, refreshing, onRefresh, onOpenAllocations }) {
  const snapshotDate = new Date().toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  return (
    <header className="shrink-0 rounded-xl border border-surface-border bg-white px-3 py-2 shadow-card sm:px-4">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-end gap-2">
            <h1 className="text-base font-semibold tracking-tight text-charcoal-900 sm:text-lg">
              Dashboard
            </h1>
            <span className="mb-1 hidden h-[3px] w-7 rounded-full bg-info-500 sm:block" aria-hidden="true" />
          </div>
          <p className="truncate text-xs text-charcoal-500">Welcome back, {name}</p>
        </div>

        <div className="hidden min-w-0 md:flex md:justify-center">
          <div className="inline-flex max-w-full items-center gap-2 rounded-full border border-surface-border bg-surface px-2.5 py-1 text-xs text-charcoal-700 sm:text-sm">
            <CalendarDays className="h-3.5 w-3.5 shrink-0 text-info-600" />
            <span className="whitespace-nowrap font-medium">{snapshotDate}</span>
            {updatedLabel && (
              <span className="truncate text-charcoal-400">· Updated {updatedLabel}</span>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center justify-end gap-1.5">
          <HeaderIconButton
            label="Refresh dashboard"
            onClick={onRefresh}
            disabled={refreshing}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          </HeaderIconButton>
          <HeaderIconButton label="Open allocations" onClick={onOpenAllocations}>
            <ArrowLeftRight className="h-3.5 w-3.5" />
          </HeaderIconButton>
        </div>
      </div>
    </header>
  );
}

export function DashboardPage() {
  const navigate = useNavigate();
  const { user, isStaff } = useAuth();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadDashboardStats = useCallback(async ({ silent = false } = {}) => {
    try {
      if (silent) setRefreshing(true);
      else setLoading(true);
      setError('');
      const response = await dashboardAPI.getStats();
      setStats(response.data.stats || response.data);
    } catch (err) {
      console.error('Failed to load dashboard stats:', err);
      setError('Failed to load dashboard data');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadDashboardStats();
  }, [loadDashboardStats]);

  const greetingName = user?.fullName || user?.name || 'User';
  const updatedLabel = formatTime(stats?.timestamp);
  const header = (
    <DashboardHeader
      name={greetingName}
      updatedLabel={updatedLabel}
      refreshing={refreshing || loading}
      onRefresh={() => loadDashboardStats({ silent: Boolean(stats) })}
      onOpenAllocations={() => navigate('/allocations')}
    />
  );

  const pageShell =
    'flex h-[calc(100dvh-3.5rem-1.5rem)] max-h-[calc(100dvh-3.5rem-1.5rem)] flex-col gap-2 overflow-hidden sm:h-[calc(100dvh-3.5rem-2rem)] sm:max-h-[calc(100dvh-3.5rem-2rem)] lg:h-[calc(100dvh-3.5rem-2.5rem)] lg:max-h-[calc(100dvh-3.5rem-2.5rem)]';

  if (loading && !stats) {
    return (
      <div className={pageShell}>
        {header}
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="h-16 animate-pulse rounded-xl bg-white shadow-card" />
          ))}
        </div>
        <div className="min-h-0 flex-1 animate-pulse rounded-xl bg-white shadow-card" />
      </div>
    );
  }

  if (error && !stats) {
    return (
      <div className={pageShell}>
        {header}
        <div className="min-h-0 flex-1 overflow-auto rounded-xl border border-surface-border bg-white">
          <EmptyState
            icon={AlertCircle}
            title="Failed to Load Dashboard"
            description={error}
            action="Retry"
            onAction={() => loadDashboardStats()}
          />
        </div>
      </div>
    );
  }

  const lowStock = stats?.inventory?.lowStock || 0;
  const primaryMetrics = [
    {
      title: 'Total Systems',
      value: stats?.systems?.total || 0,
      icon: Cpu,
      color: 'info',
      description: `${formatCount(stats?.systems?.active || 0)} active`,
      onClick: () => navigate('/workstations'),
    },
    {
      title: 'Total Allocations',
      value: stats?.allocations?.total || 0,
      icon: ArrowLeftRight,
      color: 'success',
      description: `${formatCount(stats?.allocations?.active || 0)} active`,
      onClick: () => navigate('/allocations'),
    },
    {
      title: 'Inventory Items',
      value: stats?.inventory?.total || 0,
      icon: Package,
      color: lowStock > 0 ? 'warning' : 'primary',
      description: `${formatCount(lowStock)} low stock`,
      descriptionClass: lowStock > 0 ? 'text-danger-600' : 'text-charcoal-500',
      onClick: () => navigate('/inventory'),
    },
    ...(isStaff
      ? [
          {
            title: 'Active Users',
            value: stats?.users?.active || 0,
            icon: Users,
            color: 'primary',
            description: `${formatCount(stats?.users?.total || 0)} total`,
            onClick: () => navigate('/users'),
          },
        ]
      : []),
  ];

  const inventoryCards = buildInventoryCards(stats?.inventory?.breakdown);
  const allocationStatusCards = [
    {
      label: 'Active',
      value: stats?.allocations?.active || 0,
      icon: Activity,
      color: 'success',
    },
    {
      label: 'Pending',
      value: stats?.allocations?.pending || 0,
      icon: Clock,
      color: 'warning',
    },
    {
      label: 'Overdue',
      value: stats?.allocations?.overdue || 0,
      icon: AlertCircle,
      color: 'danger',
    },
    {
      label: 'Returned',
      value: stats?.allocations?.returned || 0,
      icon: CheckCircle2,
      color: 'info',
    },
  ];

  const recentAllocations = stats?.recentAllocations || [];
  const kpiColumns = primaryMetrics.length > 3 ? 'lg:grid-cols-4' : 'sm:grid-cols-3 lg:grid-cols-3';

  return (
    <div className={pageShell}>
      {header}

      {error && (
        <div className="flex shrink-0 items-center justify-between gap-3 rounded-lg border border-danger-200 bg-danger-50 px-3 py-1.5 text-sm text-danger-700">
          <span>{error}</span>
          <button
            type="button"
            className="font-medium underline"
            onClick={() => loadDashboardStats({ silent: true })}
          >
            Retry
          </button>
        </div>
      )}

      <section className="shrink-0">
        <div className={`grid grid-cols-2 gap-2 ${kpiColumns}`}>
          {primaryMetrics.map((metric) => {
            const Icon = metric.icon;
            const accent = accents[metric.color];
            return (
              <button
                key={metric.title}
                type="button"
                onClick={metric.onClick}
                aria-label={`${metric.title}: ${formatCount(metric.value)}. ${metric.description}`}
                className="group relative flex w-full overflow-hidden rounded-xl border border-surface-border bg-white px-3 py-2.5 text-left shadow-card transition hover:border-charcoal-300 hover:shadow-card-hover"
              >
                <span className={`absolute inset-x-0 top-0 h-1 ${accent.bar}`} />
                <span className="flex w-full items-center justify-between gap-2">
                  <span className="min-w-0">
                    <span className="block text-[11px] font-semibold uppercase tracking-wide text-charcoal-500">
                      {metric.title}
                    </span>
                    <span className="mt-0.5 block text-xl font-bold tabular-nums tracking-tight text-charcoal-900 sm:text-2xl">
                      {formatCount(metric.value)}
                    </span>
                    <span
                      className={`block text-[11px] ${metric.descriptionClass || 'text-charcoal-500'}`}
                    >
                      {metric.description}
                    </span>
                  </span>
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${accent.icon}`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <div className="grid min-h-0 flex-1 gap-2 overflow-hidden lg:grid-cols-[minmax(0,1fr)_18rem]">
        <section className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border border-surface-border bg-white shadow-card">
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-surface-border px-3 py-2 sm:px-4">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-charcoal-800">Recent allocations</h2>
              <p className="truncate text-[11px] text-charcoal-500">
                Latest assignments and current status
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate('/allocations')}
              rightIcon={<ArrowRight className="h-4 w-4" />}
            >
              View all
            </Button>
          </div>

          {recentAllocations.length > 0 ? (
            <div className="min-h-0 flex-1 overflow-auto">
              <table className="min-w-[640px] w-full text-sm">
                <caption className="sr-only">Recent allocations</caption>
                <thead className="sticky top-0 z-10">
                  <tr className="border-b border-surface-border bg-surface-muted text-left text-xs font-medium uppercase tracking-wide text-charcoal-500">
                    <th className="px-3 py-2 sm:px-4">Item</th>
                    <th className="px-3 py-2">Type</th>
                    <th className="px-3 py-2">Assigned to</th>
                    <th className="px-3 py-2 text-right">Qty</th>
                    <th className="px-3 py-2">Allocated</th>
                    <th className="px-3 py-2 sm:px-4">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {recentAllocations.map((allocation, index) => {
                    const item = getItemPresentation(allocation);
                    const assignee = getAssignee(allocation);
                    const badge = getAllocationBadge(allocation);
                    return (
                      <tr
                        key={allocation._id || `${item.primary}-${index}`}
                        className={`cursor-pointer border-b border-surface-border last:border-b-0 transition-colors hover:bg-info-50 ${
                          index % 2 === 0 ? 'bg-white' : 'bg-surface'
                        }`}
                        onClick={() => navigate('/allocations')}
                      >
                        <td className="px-3 py-2 sm:px-4">
                          <span className="block max-w-[200px] truncate font-medium text-charcoal-800">
                            {item.primary}
                          </span>
                          {item.secondary && (
                            <span className="block max-w-[200px] truncate text-[11px] text-charcoal-500">
                              {item.secondary}
                            </span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-charcoal-600">
                          {getItemKind(allocation)}
                        </td>
                        <td className="px-3 py-2">
                          <span className="block max-w-[140px] truncate text-charcoal-800">
                            {assignee.name}
                          </span>
                          {assignee.referenceCode && (
                            <span className="block text-[11px] text-charcoal-500">
                              {assignee.referenceCode}
                            </span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-charcoal-700">
                          {formatCount(allocation.quantity || 1)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-charcoal-600">
                          {formatDate(allocation.allocationDate || allocation.createdAt)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 sm:px-4">
                          <Badge variant={badge.variant} size="sm">
                            {badge.label}
                          </Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="min-h-0 flex-1 overflow-auto">
              <EmptyState
                icon={Activity}
                title="No Recent Allocations"
                description="No allocations have been made recently"
              />
            </div>
          )}
        </section>

        <aside className="flex min-h-0 flex-col gap-2 overflow-hidden lg:overflow-y-auto">
          <section className="shrink-0 rounded-xl border border-surface-border bg-white p-2.5 shadow-card">
            <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-charcoal-500">
              Allocation status
            </h3>
            <div className="grid grid-cols-2 gap-2 lg:grid-cols-1">
              {allocationStatusCards.map((card) => {
                const Icon = card.icon;
                const accent = accents[card.color];
                return (
                  <button
                    key={card.label}
                    type="button"
                    onClick={() => navigate('/allocations')}
                    className="flex items-center gap-2.5 rounded-lg border border-surface-border bg-white px-2.5 py-2 text-left transition hover:border-charcoal-300 hover:bg-surface"
                  >
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${accent.icon}`}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-base font-semibold tabular-nums text-charcoal-900">
                        {formatCount(card.value)}
                      </span>
                      <span className="block text-[11px] text-charcoal-500">{card.label}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {inventoryCards.length > 0 && (
            <section className="min-h-0 flex-1 rounded-xl border border-surface-border bg-white p-2.5 shadow-card">
              <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-charcoal-500">
                Inventory breakdown
              </h3>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-1">
                {inventoryCards.map((card) => {
                  const Icon = card.icon;
                  return (
                    <button
                      key={card.title}
                      type="button"
                      onClick={() => navigate('/inventory')}
                      className="flex items-center gap-2 rounded-lg border border-surface-border bg-white px-2.5 py-1.5 text-left transition hover:border-charcoal-300 hover:bg-surface"
                    >
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary-100 text-primary-700">
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-2">
                          <span className="truncate text-[11px] text-charcoal-500">{card.title}</span>
                          <span className="text-sm font-semibold tabular-nums text-charcoal-900">
                            {formatCount(card.value)}
                          </span>
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
