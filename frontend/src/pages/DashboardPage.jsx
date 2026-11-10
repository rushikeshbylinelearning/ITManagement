import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  PageLayout,
  Card,
  CardTitle,
  CardContent,
  Badge,
  Spinner,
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
  Keyboard,
  Mouse,
  Headphones,
  Cable,
} from 'lucide-react';
import { dashboardAPI } from '@/services/api';
import { useAuth } from '@/contexts/AuthContext';

const iconStyles = {
  primary: 'bg-primary-100 text-primary-700',
  success: 'bg-success-100 text-success-700',
  warning: 'bg-warning-100 text-warning-700',
  info: 'bg-info-100 text-info-700',
  danger: 'bg-danger-100 text-danger-700',
};

export function DashboardPage() {
  const navigate = useNavigate();
  const { user, isStaff } = useAuth();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    loadDashboardStats();
  }, []);

  const loadDashboardStats = async () => {
    try {
      setLoading(true);
      setError('');
      const response = await dashboardAPI.getStats();
      setStats(response.data.stats || response.data);
    } catch (err) {
      console.error('Failed to load dashboard stats:', err);
      setError('Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <PageLayout title="Dashboard" subtitle={`Welcome back, ${user?.fullName || 'User'}`}>
        <div className="flex items-center justify-center py-12">
          <Spinner size="lg" />
        </div>
      </PageLayout>
    );
  }

  if (error) {
    return (
      <PageLayout title="Dashboard" subtitle={`Welcome back, ${user?.fullName || 'User'}`}>
        <EmptyState
          icon={AlertCircle}
          title="Failed to Load Dashboard"
          description={error}
          action={{
            label: 'Retry',
            onClick: loadDashboardStats,
          }}
        />
      </PageLayout>
    );
  }

  // Section 1: Primary metrics
  const primaryMetrics = [
    {
      title: 'Total Systems',
      value: stats?.systems?.total || 0,
      icon: Cpu,
      color: 'info',
      description: `${stats?.systems?.active || 0} active`,
      onClick: () => navigate('/systems'),
    },
    {
      title: 'Total Allocations',
      value: stats?.allocations?.total || 0,
      icon: ArrowLeftRight,
      color: 'success',
      description: `${stats?.allocations?.active || 0} active`,
      onClick: () => navigate('/allocations'),
    },
    {
      title: 'Inventory Items',
      value: stats?.inventory?.total || 0,
      icon: Package,
      color: 'primary',
      description: `${stats?.inventory?.lowStock || 0} low stock`,
      onClick: () => navigate('/inventory'),
    },
    ...(isStaff
      ? [
          {
            title: 'Active Users',
            value: stats?.users?.active || 0,
            icon: Users,
            color: 'info',
            description: `${stats?.users?.total || 0} total (staff only)`,
            onClick: () => navigate('/users'),
          },
        ]
      : []),
  ];

  // Section 2: Inventory breakdown
  const inventoryBreakdown = stats?.inventory?.breakdown || {};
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
  };

  const inventoryCards = [];
  let otherCount = 0;

  Object.entries(inventoryBreakdown).forEach(([key, count]) => {
    const lowerKey = key.toLowerCase();
    if (deviceTypeMap[lowerKey]) {
      inventoryCards.push({
        title: deviceTypeMap[lowerKey].label,
        value: count,
        icon: deviceTypeMap[lowerKey].icon,
      });
    } else {
      otherCount += count;
    }
  });

  if (otherCount > 0) {
    inventoryCards.push({
      title: 'Other',
      value: otherCount,
      icon: Package,
    });
  }

  // Section 3: Allocation status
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
      color: 'success',
    },
  ];

  return (
    <PageLayout title="Dashboard" subtitle={`Welcome back, ${user?.fullName || 'User'}`}>
      <div className="space-y-6">
        {/* Section 1: Primary metrics */}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {primaryMetrics.map((metric) => {
            const Icon = metric.icon;
            return (
              <Card
                key={metric.title}
                padding={false}
                className="cursor-pointer transition-all hover:shadow-md"
                onClick={metric.onClick}
              >
                <CardContent className="p-4 sm:p-5">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-sm font-medium text-charcoal-600">{metric.title}</p>
                      <p className="mt-2 text-2xl font-bold text-charcoal-900 sm:text-3xl">
                        {metric.value}
                      </p>
                      <p className="mt-1 text-xs text-charcoal-500">{metric.description}</p>
                    </div>
                    <div className={`rounded-lg p-3 ${iconStyles[metric.color]}`}>
                      <Icon className="h-5 w-5" />
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* Section 2: Inventory breakdown */}
        {inventoryCards.length > 0 && (
          <div>
            <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-charcoal-600">
              Inventory Breakdown
            </h3>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
              {inventoryCards.map((card, index) => {
                const Icon = card.icon;
                return (
                  <Card
                    key={`${card.title}-${index}`}
                    padding={false}
                    className="cursor-pointer transition-all hover:shadow-md"
                    onClick={() => navigate('/inventory')}
                  >
                    <CardContent className="flex items-center gap-3 p-3 sm:p-4">
                      <div className={`rounded-lg p-2 ${iconStyles.primary}`}>
                        <Icon className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-xl font-semibold text-charcoal-800 sm:text-2xl">
                          {card.value}
                        </p>
                        <p className="text-xs text-charcoal-600">{card.title}</p>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>
        )}

        {/* Section 3: Allocation status */}
        <div>
          <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-charcoal-600">
            Allocation Status
          </h3>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {allocationStatusCards.map((card) => {
              const Icon = card.icon;
              return (
                <Card
                  key={card.label}
                  padding={false}
                  className="cursor-pointer transition-all hover:shadow-md"
                  onClick={() => navigate('/allocations')}
                >
                  <CardContent className="flex items-center gap-3 p-3 sm:p-4">
                    <div className={`rounded-lg p-2 ${iconStyles[card.color]}`}>
                      <Icon className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-xl font-semibold text-charcoal-800 sm:text-2xl">
                        {card.value}
                      </p>
                      <p className="text-xs text-charcoal-600">{card.label}</p>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>

        {/* Section 4: Recent allocations */}
        <Card padding={false}>
          <div className="border-b border-surface-border px-4 py-3 sm:px-5 sm:py-4">
            <CardTitle>Recent Allocations</CardTitle>
          </div>
          <CardContent className="p-4 sm:p-5">
            {stats?.recentAllocations?.length > 0 ? (
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                {stats.recentAllocations.map((allocation) => (
                  <div
                    key={allocation._id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-surface-border bg-surface-muted/30 p-3 transition-colors hover:bg-surface-muted/50"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-charcoal-800">
                        {allocation.itemCode ||
                          allocation.itemName ||
                          allocation.item?.bylineDeviceId ||
                          allocation.item?.systemId ||
                          allocation.item?.assetTag ||
                          'Allocation'}
                      </p>
                      <p className="mt-1 truncate text-xs text-charcoal-500">
                        Assigned to:{' '}
                        {allocation.allocatedTo?.name ||
                          allocation.allocatedToName ||
                          'Unknown'}
                      </p>
                    </div>
                    <Badge
                      variant={
                        allocation.status === 'active'
                          ? 'success'
                          : allocation.status === 'pending'
                          ? 'warning'
                          : 'default'
                      }
                      size="sm"
                    >
                      {allocation.status}
                    </Badge>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={Activity}
                title="No Recent Allocations"
                description="No allocations have been made recently"
              />
            )}
          </CardContent>
        </Card>
      </div>
    </PageLayout>
  );
}
