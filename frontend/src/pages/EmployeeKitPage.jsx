import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { PageLayout, Button, Card, CardContent, Badge, Spinner, EmptyState } from '@/components/ui';
import { ArrowLeft, KeyRound, Monitor, PcCase, Shield, Package } from 'lucide-react';
import { employeeKitsAPI } from '@/services/api';

const apiError = (error, fallback) =>
  error.response?.data?.msg ||
  error.response?.data?.error ||
  error.response?.data?.message ||
  fallback;

const formatDate = (value) => (value ? new Date(value).toLocaleDateString() : '—');

const COMPONENT_LABELS = {
  monitor: 'Monitor',
  keyboard: 'Keyboard',
  mouse: 'Mouse',
  mobile: 'Mobile',
  cpu: 'CPU',
  ups: 'UPS',
  other: 'Device',
};

const labelFor = (kind) => COMPONENT_LABELS[kind] || kind || 'Item';

/** Expired = red, within 30 days = amber, otherwise plain date. */
function ExpiryBadge({ date, status }) {
  if (status === 'cancelled') return <Badge variant="gray">Cancelled</Badge>;
  if (!date) return <span className="text-charcoal-500">—</span>;
  const expiry = new Date(date);
  const days = (expiry - new Date()) / (1000 * 60 * 60 * 24);
  if (days < 0) return <Badge variant="danger">Expired {formatDate(date)}</Badge>;
  if (days <= 30) return <Badge variant="warning">Expires {formatDate(date)}</Badge>;
  return <span>{formatDate(date)}</span>;
}

const SERIAL_KEYS_BY_KIND = {
  monitor: ['Monitor Serial No', 'Monitor Serial Number', 'Monitor SN'],
  keyboard: ['KB Serial No', 'Keyboard Serial No', 'Keyboard Serial Number', 'KB SN'],
  mouse: ['Mouse Serial No', 'Mouse Serial Number', 'Mouse SN'],
  cpu: ['CPU Serial No', 'CPU Serial Number', 'CPU SN'],
  mobile: ['Mobile Serial No', 'Mobile Serial Number', 'Phone Serial No', 'IMEI'],
  ups: ['UPS Serial No', 'UPS Serial Number'],
};

/** Return only the serial number for this specific allocated item. */
const itemSerialNumber = (item) => {
  if (item.item?.serialNumber) return item.item.serialNumber;
  const details = item.sourceDetails || {};
  if (details.matchedSerial) return details.matchedSerial;
  const kindKeys = SERIAL_KEYS_BY_KIND[String(item.componentKind || '').toLowerCase()] || [];
  for (const key of kindKeys) {
    if (details[key]) return details[key];
  }
  return '—';
};

function Section({ icon: Icon, title, count, children }) {
  return (
    <Card>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-charcoal-900">
            <Icon className="h-5 w-5 text-charcoal-500" />
            {title}
          </h2>
          <Badge variant="gray">{count}</Badge>
        </div>
        {children}
      </CardContent>
    </Card>
  );
}

export function EmployeeKitPage() {
  const { userId } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await employeeKitsAPI.getByUser(userId);
      setData(response.data);
    } catch (err) {
      setError(apiError(err, 'Could not load this employee kit'));
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <PageLayout title="Employee kit">
        <div className="flex justify-center py-16">
          <Spinner size="lg" />
        </div>
      </PageLayout>
    );
  }

  if (error || !data) {
    return (
      <PageLayout title="Employee kit">
        <EmptyState
          icon={Shield}
          title="Unable to show this kit"
          description={error || 'Unknown error'}
          actionLabel="Back to workstations"
          onAction={() => navigate('/workstations')}
        />
      </PageLayout>
    );
  }

  const { user, kits, allocations, software, accounts, summary } = data;
  const kitComponents = kits.flatMap((kit) =>
    (kit.components || [])
      .filter((component) => component.status === 'active')
      .map((component) => ({ kit, component }))
  );

  return (
    <PageLayout
      title={user.name}
      subtitle={[user.department, user.referenceCode].filter(Boolean).join(' · ') || user.email}
      action={
        <Button
          variant="outline"
          leftIcon={<ArrowLeft className="h-4 w-4" />}
          onClick={() => navigate('/workstations')}
        >
          Back
        </Button>
      }
    >
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ['Workstation kits', summary.kits],
          ['Allocated items', summary.allocations],
          ['Software', summary.software],
          ['Logins', summary.accounts],
        ].map(([label, value]) => (
          <Card key={label}>
            <CardContent>
              <p className="text-xs uppercase tracking-wide text-charcoal-500">{label}</p>
              <p className="text-2xl font-semibold">{value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Section icon={PcCase} title="Workstation kits" count={kits.length}>
        {kits.length === 0 ? (
          <p className="text-sm text-charcoal-500">No workstation kit is assigned to this employee.</p>
        ) : (
          <ul className="divide-y divide-surface-border">
            {kits.map((kit) => (
              <li key={kit._id} className="flex items-center justify-between py-3 text-sm">
                <div>
                  <p className="font-medium">{kit.name}</p>
                  <p className="text-charcoal-500">
                    {kit.workstationId || kit.systemId} · {kit.location || 'No location'} · Assigned{' '}
                    {formatDate(kit.assignedDate)}
                  </p>
                </div>
                <Button variant="ghost" onClick={() => navigate(`/workstations/${kit._id}`)}>
                  Open kit
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section icon={Monitor} title="IT hardware and peripherals" count={kitComponents.length + allocations.length}>
        {kitComponents.length + allocations.length === 0 ? (
          <p className="text-sm text-charcoal-500">No hardware is allocated to this employee.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-surface-border text-sm">
              <thead className="bg-surface-muted text-left text-xs uppercase tracking-wide text-charcoal-500">
                <tr>
                  <th className="px-3 py-2">Item</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2">Code / asset</th>
                  <th className="px-3 py-2">Serial No</th>
                  <th className="px-3 py-2">Source</th>
                  <th className="px-3 py-2">Allocated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-border">
                {kitComponents.map(({ kit, component }) => (
                  <tr key={`kit-${component._id}`}>
                    <td className="px-3 py-2 font-medium">
                      {component.componentType || component.asset?.name || 'Component'}
                    </td>
                    <td className="px-3 py-2">{labelFor(component.hardwareRole)}</td>
                    <td className="px-3 py-2">{component.asset?.assetId || '—'}</td>
                    <td className="px-3 py-2 font-mono text-xs">
                      {component.asset?.serialNumber || '—'}
                    </td>
                    <td className="px-3 py-2">
                      <Badge variant="info">Kit: {kit.name}</Badge>
                    </td>
                    <td className="px-3 py-2">{formatDate(component.addedDate)}</td>
                  </tr>
                ))}
                {allocations.map((item) => (
                  <tr key={item._id}>
                    <td className="px-3 py-2 font-medium">{item.itemName || '—'}</td>
                    <td className="px-3 py-2">{labelFor(item.componentKind)}</td>
                    <td className="px-3 py-2">{item.itemCode || '—'}</td>
                    <td className="px-3 py-2 font-mono text-xs">
                      {itemSerialNumber(item)}
                    </td>
                    <td className="px-3 py-2">
                      <Badge variant="gray">{item.itemType === 'workstation' ? 'Kit' : 'Allocation'}</Badge>
                    </td>
                    <td className="px-3 py-2">{formatDate(item.allocationDate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <Section icon={Package} title="Software and licences" count={software.length}>
        {software.length === 0 ? (
          <p className="text-sm text-charcoal-500">No software is linked to this employee.</p>
        ) : (
          <ul className="divide-y divide-surface-border text-sm">
            {software.map((item) => (
              <li key={item._id} className="flex items-center justify-between py-3">
                <div>
                  <p className="font-medium">
                    {item.name} {item.edition} {item.version}
                  </p>
                  <p className="text-charcoal-500">
                    {item.licenceType} · {item.assignmentType === 'user' ? 'User-based' : 'Device-based'}
                  </p>
                </div>
                <ExpiryBadge date={item.expiryDate} />
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section icon={KeyRound} title="Logins and subscriptions" count={accounts.length}>
        {accounts.length === 0 ? (
          <p className="text-sm text-charcoal-500">No logins are allocated to this employee.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-surface-border text-sm">
              <thead className="bg-surface-muted text-left text-xs uppercase tracking-wide text-charcoal-500">
                <tr>
                  <th className="px-3 py-2">Account</th>
                  <th className="px-3 py-2">Login ID</th>
                  <th className="px-3 py-2">Subscription</th>
                  <th className="px-3 py-2">Expiry</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-border">
                {accounts.map((account) => (
                  <tr key={account._id}>
                    <td className="px-3 py-2 font-medium">{account.accountName}</td>
                    <td className="px-3 py-2">{account.loginId || '—'}</td>
                    <td className="px-3 py-2">{account.subscriptionType || '—'}</td>
                    <td className="px-3 py-2">
                      <ExpiryBadge date={account.expiryDate} status={account.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-3 text-xs text-charcoal-500">
              Passwords are not stored in this system. Get them from the account owner or your password manager.
            </p>
          </div>
        )}
      </Section>

    </PageLayout>
  );
}

export default EmployeeKitPage;
