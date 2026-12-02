import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  PageLayout,
  Button,
  Card,
  CardContent,
  Badge,
  Input,
  Select,
  SortControls,
  Spinner,
  EmptyState,
  Pagination,
  Modal,
} from '@/components/ui';
import {
  Monitor,
  Plus,
  Search,
  Eye,
  QrCode,
  Download,
  AlertTriangle,
  Cable,
  KeyRound,
  Users,
  PcCase,
} from 'lucide-react';
import { workstationsAPI } from '@/services/api';
import { useAuth } from '@/contexts/AuthContext';
import { EmployeeKitsSection } from '@/components/workstations/EmployeeKitsSection';
import { SoftwareAccountsSection } from '@/components/workstations/SoftwareAccountsSection';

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
      return 'success';
    case 'pending':
    case 'maintenance':
      return 'warning';
    case 'retired':
      return 'danger';
    default:
      return 'default';
  }
};

export function WorkstationsPage() {
  const { user, isAdmin, isManager, isStaff } = useAuth();
  const canManage = isAdmin || isManager;
  const navigate = useNavigate();
  const [workstations, setWorkstations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState('desc');
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [showCreate, setShowCreate] = useState(false);
  const [showStock, setShowStock] = useState(false);
  const [showExceptions, setShowExceptions] = useState(false);
  const [activeTab, setActiveTab] = useState(isStaff ? 'employees' : 'kits');

  const loadWorkstations = useCallback(async () => {
    try {
      setLoading(true);
      const response = await workstationsAPI.getAll({
        page: currentPage,
        limit: 12,
        search: searchTerm || undefined,
        status: statusFilter !== 'all' ? statusFilter : undefined,
        sortBy,
        sortOrder,
      });
      setWorkstations(response.data.workstations || []);
      setTotalPages(response.data.pagination?.pages || 1);
    } catch (error) {
      console.error('Failed to load workstations:', error);
    } finally {
      setLoading(false);
    }
  }, [currentPage, searchTerm, statusFilter, sortBy, sortOrder]);

  useEffect(() => {
    loadWorkstations();
  }, [loadWorkstations]);

  const handleExport = async () => {
    try {
      const response = await workstationsAPI.exportReport();
      const url = URL.createObjectURL(response.data);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'workstation-allocations.csv';
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      alert(apiError(error, 'Failed to export allocation report'));
    }
  };

  return (
    <PageLayout
      title={isStaff ? 'Workstation Kits' : 'My Workstation'}
      subtitle={
        isStaff
          ? 'View everything allocated per employee — IT hardware, software, and logins'
          : 'View the workstation kit, hardware, software, and logins assigned to you'
      }
      action={
        <div className="flex flex-wrap gap-2">
          {!isStaff && user?._id && (
            <Button
              variant="primary"
              leftIcon={<PcCase className="h-4 w-4" />}
              onClick={() => navigate(`/workstations/employee/${user._id}`)}
            >
              View my full kit
            </Button>
          )}
          {canManage && activeTab === 'kits' && (
            <>
            <Button
              variant="outline"
              leftIcon={<AlertTriangle className="h-4 w-4" />}
              onClick={() => setShowExceptions(true)}
            >
              Exceptions
            </Button>
            <Button
              variant="outline"
              leftIcon={<Cable className="h-4 w-4" />}
              onClick={() => setShowStock(true)}
            >
              Cable stock
            </Button>
            <Button
              variant="outline"
              leftIcon={<Download className="h-4 w-4" />}
              onClick={handleExport}
            >
              Export report
            </Button>
            <Button
              variant="primary"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={() => setShowCreate(true)}
            >
              New workstation
            </Button>
            </>
          )}
        </div>
      }
    >
      {isStaff && (
        <div className="mb-4 flex flex-wrap gap-2 border-b border-surface-border pb-3">
          {[
            { id: 'employees', label: 'Employee Kits', icon: Users },
            { id: 'logins', label: 'Software & Logins', icon: KeyRound },
            { id: 'kits', label: 'Hardware Kits', icon: Monitor },
          ].map(({ id, label, icon: Icon }) => (
            <Button
              key={id}
              size="sm"
              variant={activeTab === id ? 'primary' : 'outline'}
              leftIcon={<Icon className="h-4 w-4" />}
              onClick={() => setActiveTab(id)}
            >
              {label}
            </Button>
          ))}
        </div>
      )}

      {isStaff && activeTab === 'employees' && <EmployeeKitsSection />}
      {isStaff && activeTab === 'logins' && <SoftwareAccountsSection canManage={canManage} />}

      {(!isStaff || activeTab === 'kits') && (
      <div className="space-y-3">
        <Card padding={false}>
          <CardContent className="p-3">
            <div className="filter-bar">
              <div className="filter-grow">
                <Input
                  placeholder="Search employee, code, workstation ID, serial, location..."
                  value={searchTerm}
                  onChange={(event) => {
                    setSearchTerm(event.target.value);
                    setCurrentPage(1);
                  }}
                  icon={<Search className="w-4 h-4" />}
                />
              </div>
              <div className="filter-select">
                <Select
                  value={statusFilter}
                  onChange={(event) => {
                    setStatusFilter(event.target.value);
                    setCurrentPage(1);
                  }}
                  options={[
                    { value: 'all', label: 'All Status' },
                    { value: 'pending', label: 'Available / Pending' },
                    { value: 'active', label: 'Allocated' },
                    { value: 'inactive', label: 'Returned' },
                    { value: 'maintenance', label: 'Under repair' },
                    { value: 'retired', label: 'Retired' },
                  ]}
                />
              </div>
              <SortControls
                sortBy={sortBy}
                sortOrder={sortOrder}
                onSortByChange={(value) => {
                  setSortBy(value);
                  setCurrentPage(1);
                }}
                onSortOrderChange={setSortOrder}
                options={[
                  { value: 'createdAt', label: 'Date Created' },
                  { value: 'workstationId', label: 'Workstation ID' },
                  { value: 'name', label: 'Name' },
                  { value: 'status', label: 'Status' },
                  { value: 'assignedDate', label: 'Allocated' },
                ]}
              />
            </div>
          </CardContent>
        </Card>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Spinner size="lg" />
          </div>
        ) : workstations.length === 0 ? (
          <EmptyState
            icon={Monitor}
            title="No workstations found"
            description={
              searchTerm || statusFilter !== 'all'
                ? 'Try adjusting your filters'
                : canManage
                  ? 'Create a kit, then add hardware and cables'
                  : 'No workstation is currently assigned to you'
            }
            action={
              canManage && {
                label: 'New workstation',
                onClick: () => setShowCreate(true),
              }
            }
          />
        ) : (
          <>
            <div className="content-grid">
              {workstations.map((kit) => (
                <Card key={kit._id} padding={false} className="hover:shadow-card-hover transition-shadow">
                  <CardContent className="p-4">
                    <div className="mb-4 flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-semibold text-charcoal-800">
                          {kit.workstationId || kit.systemId}
                        </h3>
                        <p className="text-sm text-charcoal-500">{kit.name}</p>
                      </div>
                      <Badge variant={statusColor(kit.status)} size="sm">
                        {kit.status}
                      </Badge>
                    </div>
                    <p className="mb-3 text-sm text-charcoal-600">
                      {kit.assignedTo?.name || 'Unassigned'}
                      {kit.assignedTo?.referenceCode
                        ? ` (${kit.assignedTo.referenceCode})`
                        : ''}
                    </p>
                    <p className="mb-4 text-xs text-charcoal-500">
                      {(kit.components || []).filter((item) => !item.status || item.status === 'active').length}{' '}
                      hardware · {(kit.accessories || []).filter((item) => item.status === 'active').length}{' '}
                      accessory types
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        leftIcon={<Eye className="h-4 w-4" />}
                        onClick={() =>
                          navigate(`/workstations/${kit.workstationId || kit._id}`)
                        }
                      >
                        Details
                      </Button>
                      {kit.qrCode && (
                        <Button
                          variant="outline"
                          size="sm"
                          leftIcon={<QrCode className="h-4 w-4" />}
                          onClick={() => window.open(`${API_ORIGIN}${kit.qrCode}`, '_blank')}
                        >
                          QR
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
            {totalPages > 1 && (
              <div className="flex justify-center">
                <Pagination
                  currentPage={currentPage}
                  totalPages={totalPages}
                  onPageChange={setCurrentPage}
                />
              </div>
            )}
          </>
        )}
      </div>
      )}

      {showCreate && (
        <CreateWorkstationModal
          onClose={() => setShowCreate(false)}
          onCreated={(kit) => {
            setShowCreate(false);
            navigate(`/workstations/${kit.workstationId || kit._id}`);
          }}
        />
      )}
      {showStock && <StockModal onClose={() => setShowStock(false)} />}
      {showExceptions && <ExceptionsModal onClose={() => setShowExceptions(false)} />}
    </PageLayout>
  );
}

function CreateWorkstationModal({ onClose, onCreated }) {
  const [form, setForm] = useState({
    name: '',
    location: '',
    type: 'workstation',
    status: 'pending',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      const response = await workstationsAPI.create(form);
      onCreated(response.data.workstation);
    } catch (err) {
      setError(apiError(err, 'Failed to create workstation'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal isOpen onClose={onClose} title="Create workstation kit" size="md">
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded border border-danger-200 bg-danger-50 px-4 py-3 text-danger-700">
            {error}
          </div>
        )}
        <Input
          label="Kit name"
          value={form.name}
          required
          onChange={(event) => setForm({ ...form, name: event.target.value })}
          placeholder="e.g. Editorial Desk 12"
        />
        <Input
          label="Location"
          value={form.location}
          onChange={(event) => setForm({ ...form, location: event.target.value })}
        />
        <Select
          label="Type"
          value={form.type}
          onChange={(event) => setForm({ ...form, type: event.target.value })}
          options={[
            { value: 'workstation', label: 'Workstation' },
            { value: 'desktop', label: 'Desktop' },
            { value: 'laptop', label: 'Laptop' },
          ]}
        />
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={loading}>
            Create kit
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function StockModal({ onClose }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    workstationsAPI
      .accessoryStock()
      .then((response) => setData(response.data))
      .finally(() => setLoading(false));
  }, []);

  return (
    <Modal isOpen onClose={onClose} title="Accessory stock balance" size="lg">
      {loading ? (
        <div className="flex justify-center py-8">
          <Spinner />
        </div>
      ) : (
        <div className="space-y-4">
          <div>
            <h4 className="mb-2 text-sm font-semibold">In kits</h4>
            <ul className="space-y-1 text-sm">
              {Object.entries(data?.kitQuantities || {}).map(([type, qty]) => (
                <li key={type} className="flex justify-between">
                  <span>{type}</span>
                  <span>{qty}</span>
                </li>
              ))}
              {Object.keys(data?.kitQuantities || {}).length === 0 && (
                <li className="text-charcoal-500">No kit quantities yet</li>
              )}
            </ul>
          </div>
          <div>
            <h4 className="mb-2 text-sm font-semibold">Inventory on hand</h4>
            <ul className="space-y-1 text-sm">
              {(data?.inventory || []).map((item) => (
                <li key={item.id} className="flex justify-between gap-3">
                  <span>
                    {item.name} ({item.itemCode})
                  </span>
                  <span>
                    {item.quantity} · {item.status}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </Modal>
  );
}

function ExceptionsModal({ onClose }) {
  const [kits, setKits] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    workstationsAPI
      .exceptions()
      .then((response) => setKits(response.data.workstations || []))
      .finally(() => setLoading(false));
  }, []);

  return (
    <Modal isOpen onClose={onClose} title="Missing / damaged accessories" size="lg">
      {loading ? (
        <div className="flex justify-center py-8">
          <Spinner />
        </div>
      ) : kits.length === 0 ? (
        <EmptyState
          icon={AlertTriangle}
          title="No exceptions"
          description="No missing or damaged kit items reported"
        />
      ) : (
        <ul className="space-y-3 text-sm">
          {kits.map((kit) => (
            <li key={kit._id} className="rounded-lg border border-surface-border p-3">
              <p className="font-medium">
                {kit.workstationId || kit.systemId} · {kit.name}
              </p>
              {(kit.components || [])
                .filter((item) => ['missing', 'damaged', 'under-repair'].includes(item.status))
                .map((item) => (
                  <p key={item._id} className="text-charcoal-600">
                    {item.componentType}: {item.status}
                  </p>
                ))}
              {(kit.accessories || [])
                .filter((item) => ['missing', 'damaged'].includes(item.status))
                .map((item) => (
                  <p key={item._id} className="text-charcoal-600">
                    {item.accessoryType} x{item.quantity}: {item.status}
                  </p>
                ))}
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
