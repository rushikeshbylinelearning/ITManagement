import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  PageLayout,
  Button,
  Card,
  CardContent,
  Badge,
  Input,
  Select,
  Spinner,
  EmptyState,
  Modal,
  Textarea,
} from '@/components/ui';
import {
  ArrowLeft,
  Cable,
  History,
  Monitor,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  Shield,
  User,
} from 'lucide-react';
import { inventoryAPI, usersAPI, workstationsAPI } from '@/services/api';
import { useAuth } from '@/contexts/AuthContext';

const API_ORIGIN = import.meta.env.DEV
  ? 'http://localhost:5001'
  : 'https://itmanagement.bylinelms.com';

const apiError = (error, fallback) =>
  error.response?.data?.msg ||
  error.response?.data?.error ||
  error.response?.data?.message ||
  fallback;

const statusColor = (status) => {
  switch (status) {
    case 'active':
    case 'available':
    case 'installed':
      return 'success';
    case 'assigned':
    case 'allocated':
      return 'info';
    case 'pending':
    case 'under-repair':
    case 'maintenance':
      return 'warning';
    case 'damaged':
    case 'missing':
    case 'retired':
    case 'lost':
      return 'danger';
    default:
      return 'default';
  }
};

export function WorkstationDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { isAdmin, isManager, isStaff } = useAuth();
  const canManage = isAdmin || isManager;
  const [details, setDetails] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [section, setSection] = useState('overview');

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const response = await workstationsAPI.getById(id);
      setDetails(response.data);
    } catch (err) {
      setError(apiError(err, 'Failed to load workstation'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const kit = details?.workstation;
  const tabs = [
    ['overview', 'Overview'],
    ['hardware', 'Hardware'],
    ['accessories', 'Accessories & Cables'],
    ['software', 'Software & Licences'],
    ['history', 'Allocation History'],
    ['transactions', 'Transactions'],
  ];

  if (loading) {
    return (
      <PageLayout title="Workstation">
        <div className="flex justify-center py-16">
          <Spinner size="lg" />
        </div>
      </PageLayout>
    );
  }

  if (error || !kit) {
    return (
      <PageLayout title="Workstation">
        <EmptyState
          icon={Monitor}
          title="Workstation not found"
          description={error || 'This kit does not exist or you do not have access'}
          action={{ label: 'Back to kits', onClick: () => navigate('/workstations') }}
        />
      </PageLayout>
    );
  }

  return (
    <PageLayout
      title={kit.workstationId || kit.systemId}
      subtitle={kit.name}
      action={
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" leftIcon={<ArrowLeft className="h-4 w-4" />} onClick={() => navigate('/workstations')}>
            Back
          </Button>
          <Button
            variant="outline"
            leftIcon={<Printer className="h-4 w-4" />}
            onClick={() => window.print()}
          >
            Print checklist
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2 print:hidden">
          {tabs.map(([value, label]) => (
            <Button
              key={value}
              size="sm"
              variant={section === value ? 'primary' : 'outline'}
              onClick={() => setSection(value)}
            >
              {label}
            </Button>
          ))}
        </div>

        {section === 'overview' && (
          <OverviewSection
            kit={kit}
            software={details.software}
            allocations={details.allocations}
            canManage={canManage}
            onReload={load}
          />
        )}
        {section === 'hardware' && (
          <HardwareSection kit={kit} canManage={canManage} onReload={load} />
        )}
        {section === 'accessories' && (
          <AccessoriesSection kit={kit} canManage={canManage} onReload={load} />
        )}
        {section === 'software' && (
          <SoftwareSection
            kit={kit}
            software={details.software}
            canManage={canManage}
            isStaff={isStaff}
            onReload={load}
          />
        )}
        {section === 'history' && (
          <HistorySection allocations={details.allocations} history={details.history} />
        )}
        {section === 'transactions' && (
          <TransactionsSection transactions={details.transactions || []} />
        )}

        <ChecklistPrint kit={kit} software={details.software} />
      </div>
    </PageLayout>
  );
}

function OverviewSection({ kit, software, allocations, canManage, onReload }) {
  const [action, setAction] = useState(null);
  const activeAllocation = (allocations || []).find((item) =>
    ['active', 'overdue', 'partial-return'].includes(item.status)
  );
  const specs = kit.specifications || {};

  const handleQr = async () => {
    try {
      const response = await workstationsAPI.generateQR(kit._id);
      const path = response.data.qrCode;
      if (path) window.open(`${API_ORIGIN}${path}`, '_blank');
      onReload();
    } catch (error) {
      alert(apiError(error, 'Failed to generate master QR'));
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_auto]">
      <Card>
        <CardContent className="space-y-4 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={statusColor(kit.status)}>{kit.status}</Badge>
            <Badge variant="default">{kit.condition}</Badge>
            {kit.location && <span className="text-sm text-charcoal-500">{kit.location}</span>}
          </div>
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Info label="Assigned employee" value={kit.assignedTo?.name || 'Unassigned'} />
            <Info label="Employee code" value={kit.assignedTo?.referenceCode || kit.assignedTo?.employeeId} />
            <Info label="System ID" value={kit.systemId} />
            <Info label="Workstation ID" value={kit.workstationId} />
            <Info label="CPU / name" value={kit.name} />
            <Info label="Serial" value={kit.serialNumber} />
            <Info label="Processor" value={specs.processor} />
            <Info label="GPU" value={specs.gpu} />
            <Info label="RAM" value={specs.ram} />
            <Info label="Storage" value={specs.storage} />
          </dl>
          {canManage && (
            <div className="flex flex-wrap gap-2 print:hidden">
              {!kit.assignedTo && (
                <Button size="sm" onClick={() => setAction('allocate')}>
                  Allocate
                </Button>
              )}
              {kit.assignedTo && (
                <>
                  <Button size="sm" variant="outline" onClick={() => setAction('transfer')}>
                    Transfer
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setAction('return')}>
                    Return kit
                  </Button>
                  {activeAllocation && !activeAllocation.acknowledgedAt && (
                    <Button size="sm" variant="outline" onClick={() => setAction('ack')}>
                      Record acknowledgement
                    </Button>
                  )}
                </>
              )}
            </div>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardContent className="space-y-3 p-4 text-center">
          {kit.qrCode ? (
            <img
              src={`${API_ORIGIN}${kit.qrCode}`}
              alt={`Master QR for ${kit.workstationId}`}
              className="mx-auto h-40 w-40 rounded-lg border border-surface-border bg-white p-2"
            />
          ) : (
            <p className="text-sm text-charcoal-500">No master QR yet</p>
          )}
          {canManage && (
            <Button size="sm" variant="outline" leftIcon={<QrCode className="h-4 w-4" />} onClick={handleQr}>
              {kit.qrCode ? 'Regenerate master QR' : 'Generate master QR'}
            </Button>
          )}
          <p className="text-xs text-charcoal-500">
            Encodes workstation ID only. Individual asset QR codes stay unchanged.
          </p>
          <p className="text-xs text-charcoal-500">{software?.length || 0} software record(s)</p>
        </CardContent>
      </Card>
      {action && (
        <AllocationActionModal
          kit={kit}
          action={action}
          onClose={() => setAction(null)}
          onDone={() => {
            setAction(null);
            onReload();
          }}
        />
      )}
    </div>
  );
}

function HardwareSection({ kit, canManage, onReload }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const components = kit.components || [];

  const search = async () => {
    setSearching(true);
    try {
      const response = await workstationsAPI.searchAssets({
        q: query,
        kitId: kit._id,
      });
      setResults(response.data.assets || []);
    } finally {
      setSearching(false);
    }
  };

  const addAsset = async (asset) => {
    try {
      await workstationsAPI.addComponent(kit._id, {
        assetId: asset._id,
        componentType: asset.category,
      });
      onReload();
    } catch (error) {
      alert(apiError(error, 'Could not add asset'));
    }
  };

  const updateStatus = async (component, status) => {
    try {
      await workstationsAPI.updateComponent(kit._id, component._id, { status });
      onReload();
    } catch (error) {
      alert(apiError(error, 'Could not update component'));
    }
  };

  return (
    <div className="space-y-4">
      {canManage && (
        <Card className="print:hidden">
          <CardContent className="space-y-3 p-4">
            <p className="text-sm font-medium">Add existing inventory asset</p>
            <div className="flex flex-wrap gap-2">
              <div className="min-w-[12rem] flex-1">
                <Input
                  placeholder="Asset ID, serial, category, make..."
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  icon={<Search className="h-4 w-4" />}
                />
              </div>
              <Button onClick={search} loading={searching} leftIcon={<Search className="h-4 w-4" />}>
                Search
              </Button>
            </div>
            {results.length > 0 && (
              <ul className="divide-y divide-surface-border rounded-lg border border-surface-border">
                {results.map((asset) => (
                  <li key={asset._id} className="flex items-center justify-between gap-3 p-3 text-sm">
                    <div>
                      <p className="font-medium">
                        {asset.assetId} · {asset.name}
                      </p>
                      <p className="text-charcoal-500">
                        {asset.category} · {asset.serialNumber || 'No serial'} · {asset.status}
                        {asset.system ? ` · kit ${asset.system.workstationId || asset.system.systemId}` : ''}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      disabled={!asset.availableForKit}
                      onClick={() => addAsset(asset)}
                    >
                      {asset.availableForKit ? 'Add' : 'Unavailable'}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}
      {components.length === 0 ? (
        <EmptyState icon={Monitor} title="No hardware yet" description="Search assets by ID or serial and add them to this kit" />
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead>
              <tr className="border-b border-surface-border text-charcoal-500">
                <th className="p-2">Asset ID</th>
                <th className="p-2">Item</th>
                <th className="p-2">Serial</th>
                <th className="p-2">Status</th>
                {canManage && <th className="p-2 print:hidden">Actions</th>}
              </tr>
            </thead>
            <tbody>
              {components.map((component) => (
                <tr key={component._id} className="border-b border-surface-border">
                  <td className="p-2">{component.asset?.assetId || '—'}</td>
                  <td className="p-2">
                    {component.componentType} · {component.asset?.brand || component.asset?.name || ''}
                  </td>
                  <td className="p-2">{component.asset?.serialNumber || '—'}</td>
                  <td className="p-2">
                    <Badge variant={statusColor(component.status)} size="sm">
                      {component.status}
                    </Badge>
                  </td>
                  {canManage && component.status === 'active' && (
                    <td className="space-x-2 p-2 print:hidden">
                      <Button size="sm" variant="outline" onClick={() => updateStatus(component, 'returned')}>
                        Return
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => updateStatus(component, 'damaged')}>
                        Damaged
                      </Button>
                      <ReplaceButton kitId={kit._id} component={component} onReload={onReload} />
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function ReplaceButton({ kitId, component, onReload }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);

  const search = async () => {
    const response = await workstationsAPI.searchAssets({ q: query, kitId });
    setResults(response.data.assets || []);
  };

  const replaceWith = async (asset) => {
    setLoading(true);
    try {
      await workstationsAPI.replaceComponent(kitId, component._id, {
        assetId: asset._id,
        reason: 'Replacement',
      });
      setOpen(false);
      onReload();
    } catch (error) {
      alert(apiError(error, 'Replacement failed'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Button size="sm" variant="outline" leftIcon={<RefreshCw className="h-3 w-3" />} onClick={() => setOpen(true)}>
        Replace
      </Button>
      {open && (
        <Modal isOpen onClose={() => setOpen(false)} title="Replace component" size="md">
          <div className="space-y-3">
            <p className="text-sm text-charcoal-600">
              Returning {component.asset?.assetId} does not change the workstation ID or master QR.
            </p>
            <div className="flex gap-2">
              <Input
                placeholder="Search replacement by asset ID or serial"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
              <Button type="button" onClick={search}>Search</Button>
            </div>
            <ul className="space-y-2">
              {results.filter((asset) => asset.availableForKit).map((asset) => (
                <li key={asset._id} className="flex items-center justify-between text-sm">
                  <span>{asset.assetId} · {asset.name}</span>
                  <Button size="sm" loading={loading} onClick={() => replaceWith(asset)}>
                    Use
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        </Modal>
      )}
    </>
  );
}

function AccessoriesSection({ kit, canManage, onReload }) {
  const [types, setTypes] = useState([]);
  const [inventory, setInventory] = useState([]);
  const [form, setForm] = useState({
    accessoryType: 'HDMI Cable',
    quantity: 1,
    inventoryItemId: '',
  });

  useEffect(() => {
    workstationsAPI.accessoryTypes().then((response) => setTypes(response.data.types || []));
    inventoryAPI.getAll({ limit: 100 }).then((response) => setInventory(response.data.items || response.data.inventory || []));
  }, []);

  const add = async (event) => {
    event.preventDefault();
    try {
      await workstationsAPI.addAccessory(kit._id, {
        ...form,
        inventoryItemId: form.inventoryItemId || undefined,
        quantity: Number(form.quantity),
      });
      onReload();
    } catch (error) {
      alert(apiError(error, 'Could not add accessory'));
    }
  };

  const returnItem = async (accessory) => {
    try {
      await workstationsAPI.returnAccessory(kit._id, accessory._id, {
        quantity: accessory.quantity,
      });
      onReload();
    } catch (error) {
      alert(apiError(error, 'Could not return accessory'));
    }
  };

  return (
    <div className="space-y-4">
      {canManage && (
        <form onSubmit={add} className="grid gap-3 rounded-lg border border-surface-border p-4 sm:grid-cols-4 print:hidden">
          <Select
            label="Type"
            value={form.accessoryType}
            onChange={(event) => setForm({ ...form, accessoryType: event.target.value })}
            options={types.map((type) => ({ value: type, label: type }))}
          />
          <Input
            label="Quantity"
            type="number"
            min="1"
            value={form.quantity}
            onChange={(event) => setForm({ ...form, quantity: event.target.value })}
          />
          <Select
            label="Deduct from inventory (optional)"
            value={form.inventoryItemId}
            onChange={(event) => setForm({ ...form, inventoryItemId: event.target.value })}
            options={[
              { value: '', label: 'Quantity only — no serial' },
              ...inventory.map((item) => ({
                value: item._id,
                label: `${item.name} (${item.quantity} in stock)`,
              })),
            ]}
          />
          <div className="flex items-end">
            <Button type="submit" leftIcon={<Cable className="h-4 w-4" />}>
              Add cables
            </Button>
          </div>
        </form>
      )}
      {(kit.accessories || []).length === 0 ? (
        <EmptyState
          icon={Cable}
          title="No accessories"
          description="Track HDMI, power, and LAN cables by type and quantity. No unique QR is required for ordinary cables."
        />
      ) : (
        <ul className="space-y-2">
          {(kit.accessories || []).map((item) => (
            <li key={item._id} className="flex items-center justify-between rounded-lg border border-surface-border p-3 text-sm">
              <div>
                <p className="font-medium">
                  {item.accessoryType} × {item.quantity}
                </p>
                <p className="text-charcoal-500">
                  {item.status} · {item.condition}
                  {item.inventoryItem?.itemCode ? ` · ${item.inventoryItem.itemCode}` : ' · not serialized'}
                </p>
              </div>
              {canManage && item.status === 'active' && (
                <Button size="sm" variant="outline" className="print:hidden" onClick={() => returnItem(item)}>
                  Return
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function SoftwareSection({ kit, software, canManage, isStaff, onReload }) {
  const [form, setForm] = useState({
    name: '',
    edition: '',
    version: '',
    licenceType: 'device',
    assignmentType: 'device',
    licenceKey: '',
    installationStatus: 'installed',
  });

  const add = async (event) => {
    event.preventDefault();
    try {
      await workstationsAPI.addSoftware(kit._id, form);
      setForm({ ...form, name: '', edition: '', version: '', licenceKey: '' });
      onReload();
    } catch (error) {
      alert(apiError(error, 'Could not associate software'));
    }
  };

  return (
    <div className="space-y-4">
      {canManage && (
        <form onSubmit={add} className="grid gap-3 rounded-lg border border-surface-border p-4 sm:grid-cols-2 print:hidden">
          <Input label="Product" required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
          <Input label="Edition / version" value={form.edition} onChange={(event) => setForm({ ...form, edition: event.target.value })} />
          <Input label="Version" value={form.version} onChange={(event) => setForm({ ...form, version: event.target.value })} />
          <Select
            label="Assignment"
            value={form.assignmentType}
            onChange={(event) => setForm({ ...form, assignmentType: event.target.value })}
            options={[
              { value: 'device', label: 'Device-based' },
              { value: 'user', label: 'User-based' },
            ]}
          />
          <Input
            label="Licence reference (stored hashed, never in QR or exports)"
            type="password"
            value={form.licenceKey}
            onChange={(event) => setForm({ ...form, licenceKey: event.target.value })}
          />
          <div className="flex items-end">
            <Button type="submit" leftIcon={<Shield className="h-4 w-4" />}>
              Associate software
            </Button>
          </div>
        </form>
      )}
      {(software || []).length === 0 ? (
        <EmptyState icon={Shield} title="No software linked" description="Associate device-based or user-based installations with this kit" />
      ) : (
        <ul className="space-y-2">
          {software.map((item) => (
            <li key={item._id} className="flex items-center justify-between rounded-lg border border-surface-border p-3 text-sm">
              <div>
                <p className="font-medium">
                  {item.name} {item.edition} {item.version}
                </p>
                <p className="text-charcoal-500">
                  {item.assignmentType} · {item.installationStatus}
                  {item.expiryDate ? ` · expires ${new Date(item.expiryDate).toLocaleDateString()}` : ''}
                  {isStaff && item.licenceKeyLast4 ? ` · ref …${item.licenceKeyLast4}` : ''}
                </p>
              </div>
              {canManage && (
                <Button
                  size="sm"
                  variant="danger"
                  className="print:hidden"
                  onClick={async () => {
                    if (!confirm('Remove this software association?')) return;
                    await workstationsAPI.removeSoftware(kit._id, item._id);
                    onReload();
                  }}
                >
                  Remove
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function HistorySection({ allocations, history }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardContent className="p-4">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
            <User className="h-4 w-4" /> Allocations
          </h3>
          {(allocations || []).length === 0 ? (
            <p className="text-sm text-charcoal-500">No allocation records</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {allocations.map((item) => (
                <li key={item._id} className="rounded-lg bg-surface-muted/60 p-3">
                  <p className="font-medium">
                    {item.allocationId} · {item.allocatedTo?.name || item.allocatedToName}
                  </p>
                  <p className="text-charcoal-500">
                    {item.status} · {item.allocationDate ? new Date(item.allocationDate).toLocaleDateString() : ''}
                    {item.acknowledgedAt ? ' · acknowledged' : ''}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardContent className="p-4">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
            <History className="h-4 w-4" /> System history
          </h3>
          {(history || []).length === 0 ? (
            <p className="text-sm text-charcoal-500">No history visible</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {history.map((item) => (
                <li key={item._id}>
                  {item.action} · {item.toUser?.name || item.fromUser?.name || ''} ·{' '}
                  {new Date(item.createdAt).toLocaleString()}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function TransactionsSection({ transactions }) {
  if (!transactions.length) {
    return (
      <EmptyState
        icon={History}
        title="No transactions"
        description="Allocation, return, replacement, and quantity changes will appear here"
      />
    );
  }
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full text-left text-sm">
        <thead>
          <tr className="border-b border-surface-border text-charcoal-500">
            <th className="p-2">When</th>
            <th className="p-2">Action</th>
            <th className="p-2">Asset</th>
            <th className="p-2">By</th>
            <th className="p-2">Reason</th>
          </tr>
        </thead>
        <tbody>
          {transactions.map((item) => (
            <tr key={item._id} className="border-b border-surface-border">
              <td className="p-2">{new Date(item.createdAt).toLocaleString()}</td>
              <td className="p-2">{item.action}</td>
              <td className="p-2">{item.asset?.assetId || '—'}</td>
              <td className="p-2">{item.performedBy?.name || '—'}</td>
              <td className="p-2">{item.reason || item.notes || '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function AllocationActionModal({ kit, action, onClose, onDone }) {
  const [users, setUsers] = useState([]);
  const [userId, setUserId] = useState('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (action === 'allocate' || action === 'transfer') {
      usersAPI.getAll({ limit: 200 }).then((response) => setUsers(response.data.users || []));
    }
  }, [action]);

  const title = {
    allocate: 'Allocate workstation',
    transfer: 'Transfer to another employee',
    return: 'Return workstation kit',
    ack: 'Record acknowledgement',
  }[action];

  const submit = async (event) => {
    event.preventDefault();
    setLoading(true);
    try {
      if (action === 'allocate') {
        await workstationsAPI.allocate(kit._id, { userId, notes, acknowledge: true });
      } else if (action === 'transfer') {
        await workstationsAPI.transfer(kit._id, { userId, notes });
      } else if (action === 'return') {
        await workstationsAPI.returnKit(kit._id, { notes, mode: 'full' });
      } else {
        await workstationsAPI.acknowledge(kit._id, { notes });
      }
      onDone();
    } catch (error) {
      alert(apiError(error, 'Action failed'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal isOpen onClose={onClose} title={title} size="md">
      <form onSubmit={submit} className="space-y-3">
        {(action === 'allocate' || action === 'transfer') && (
          <Select
            label="Employee"
            required
            value={userId}
            onChange={(event) => setUserId(event.target.value)}
            options={[
              { value: '', label: 'Select employee' },
              ...users.map((user) => ({
                value: user._id,
                label: `${user.name} (${user.referenceCode || user.email})`,
              })),
            ]}
          />
        )}
        <Textarea
          label="Notes / reason"
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          rows={3}
        />
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={loading}>Confirm</Button>
        </div>
      </form>
    </Modal>
  );
}

function ChecklistPrint({ kit, software }) {
  return (
    <section className="hidden print:block">
      <h2 className="mb-2 text-lg font-semibold">
        Handover / return checklist · {kit.workstationId}
      </h2>
      <p className="mb-4 text-sm">
        Employee: {kit.assignedTo?.name || 'Unassigned'} ({kit.assignedTo?.referenceCode || '—'})
      </p>
      <ul className="space-y-1 text-sm">
        {(kit.components || [])
          .filter((item) => item.status === 'active')
          .map((item) => (
            <li key={item._id}>
              [ ] {item.componentType} {item.asset?.assetId} {item.asset?.serialNumber}
            </li>
          ))}
        {(kit.accessories || [])
          .filter((item) => item.status === 'active')
          .map((item) => (
            <li key={item._id}>
              [ ] {item.accessoryType} × {item.quantity}
            </li>
          ))}
        {(software || []).map((item) => (
          <li key={item._id}>
            [ ] {item.name} {item.edition}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Info({ label, value }) {
  if (!value) return null;
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-charcoal-500">{label}</dt>
      <dd className="text-sm font-medium text-charcoal-800">{value}</dd>
    </div>
  );
}
