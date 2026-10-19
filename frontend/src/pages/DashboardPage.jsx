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
  TrendingUp,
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

  const statCards = [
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
      description: `${stats?.allocations?.active || 0} active, ${stats?.allocations?.overdue || 0} overdue`,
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
            description: `${stats?.users?.total || 0} total users`,
            onClick: () => navigate('/users'),
          },
        ]
      : []),
  ];

  // Build inventory breakdown cards from stats.inventory.breakdown
  const inventoryBreakdown = stats?.inventory?.breakdown || {};
  const inventoryCards = [];

  // Map known device types to icons
  const deviceTypeMap = {
    keyboard: { icon: Keyboard, label: 'Keyboards' },
    mouse: { icon: Mouse, label: 'Mice' },
    monitor: { icon: Monitor, label: 'Monitors' },
    headphone: { icon: Headphones, label: 'Headsets' },
    headphones: { icon: Headphones, label: 'Headsets' },
    cable: { icon: Cable, label: 'Cables' },
    cables: { icon: Cable, label: 'Cables' },
  };

  let otherCount = 0;

  Object.entries(inventoryBreakdown).forEach(([key, count]) => {
    const lowerKey = key.toLowerCase();
    if (deviceTypeMap[lowerKey]) {
      inventoryCards.push({
        title: deviceTypeMap[lowerKey].label,
        value: count,
        icon: deviceTypeMap[lowerKey].icon,
        color: 'primary',
        onClick: () => navigate('/inventory'),
      });
    } else {
      otherCount += count;
    }
  });

  // Add "Other Inventory" card if there are unmapped items
  if (otherCount > 0) {
    inventoryCards.push({
      title: 'Other Inventory',
      value: otherCount,
      icon: Package,
      color: 'primary',
      onClick: () => navigate('/inventory'),
    });
  }

  const activityItems = [
    {
      label: 'Pending Allocations',
      value: stats?.allocations?.pending || 0,
      icon: Clock,
      color: 'warning',
    },
    {
      label: 'Overdue Allocations',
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
      <div className="space-y-4">
        {/* Main stats row */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-4">
          {statCards.map((stat) => {
            const Icon = stat.icon;
            return (
              <Card
                key={stat.title}
                padding={false}
                className="cursor-pointer transition-shadow hover:shadow-card-hover"
                onClick={stat.onClick}
              >
                <CardContent className="p-3 sm:p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-charcoal-500 sm:text-sm">
                        {stat.title}
                      </p>
                      <p className="mt-1 text-xl font-semibold text-charcoal-800 sm:text-2xl">
                        {stat.value}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-charcoal-500">
                        {stat.description}
                      </p>
                    </div>
                    <div className={`rounded-md p-2 ${iconStyles[stat.color]}`}>
                      <Icon className="h-4 w-4" />
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* Inventory breakdown row */}
        {inventoryCards.length > 0 && (
          <div>
            <h3 className="mb-2 text-sm font-medium text-charcoal-600">Inventory Breakdown</h3>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
              {inventoryCards.map((card) => {
                const Icon = card.icon;
                return (
                  <Card
                    key={card.title}
                    padding={false}
                    className="cursor-pointer transition-shadow hover:shadow-card-hover"
                    onClick={card.onClick}
                  >
                    <CardContent className="flex items-center gap-3 p-3 sm:p-4">
                      <div className={`rounded-md p-2 ${iconStyles[card.color]}`}>
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xl font-semibold text-charcoal-800 sm:text-2xl">
                          {card.value}
                        </p>
                        <p className="truncate text-xs text-charcoal-500">{card.title}</p>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>
        )}

        {/* Activity items row */}
        <div className="grid grid-cols-3 gap-3">
          {activityItems.map((item) => {
            const Icon = item.icon;
            return (
              <Card key={item.label} padding={false}>
                <CardContent className="flex items-center gap-3 p-3 sm:p-4">
                  <div className={`rounded-md p-2 ${iconStyles[item.color]}`}>
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xl font-semibold text-charcoal-800 sm:text-2xl">
                      {item.value}
                    </p>
                    <p className="truncate text-xs text-charcoal-500">{item.label}</p>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* Recent lists side-by-side, wider on desktop */}
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
          <Card padding={false}>
            <div className="border-b border-surface-border px-4 py-3">
              <CardTitle>Recent Allocations</CardTitle>
            </div>
            <CardContent className="p-3 sm:p-4">
              {stats?.recentAllocations?.length > 0 ? (
                <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
                  {stats.recentAllocations.map((allocation) => (
                    <div
                      key={allocation._id}
                      className="flex cursor-pointer items-start justify-between gap-2 rounded-lg bg-surface-muted/70 p-2.5 transition-colors hover:bg-surface-muted"
                      onClick={() => navigate('/allocations')}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-charcoal-800">
                          {allocation.system?.systemId || allocation.asset?.assetTag}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-charcoal-500">
                          Assigned to: {allocation.assignedTo?.fullName}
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
      </div>
    </PageLayout>
  );
}
