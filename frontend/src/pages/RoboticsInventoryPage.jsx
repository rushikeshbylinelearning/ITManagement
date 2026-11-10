import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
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
  GroupedInventoryList,
} from '@/components/ui';
import { Cpu, Plus, Search, Edit, Download, LayoutGrid, List } from 'lucide-react';
import { roboticsInventoryAPI } from '@/services/api';
import { useAuth } from '@/contexts/AuthContext';
import { fetchAllPages } from '@/utils/fetchAllPages';

export function RoboticsInventoryPage() {
  const { isAdmin, isManager } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState('desc');
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [viewMode, setViewMode] = useState('grid');
  const itemsPerPage = 20;

  useEffect(() => {
    loadRoboticsInventory();
  }, [currentPage, searchTerm, typeFilter, sortBy, sortOrder, viewMode]);

  const loadRoboticsInventory = async () => {
    try {
      setLoading(true);
      const params = {
        search: searchTerm,
        category: typeFilter !== 'all' ? typeFilter : undefined,
        sortBy,
        sortOrder,
      };

      if (viewMode === 'list') {
        setItems(await fetchAllPages(roboticsInventoryAPI.getAll, params));
        setTotalPages(1);
      } else {
        const response = await roboticsInventoryAPI.getAll({
          ...params,
          page: currentPage,
          limit: itemsPerPage,
        });
        setItems(response.data.items || []);
        setTotalPages(response.data.pagination?.pages || 1);
      }
    } catch (error) {
      console.error('Failed to load robotics inventory:', error);
    } finally {
      setLoading(false);
    }
  };

  const getConditionColor = (condition) => {
    switch (condition) {
      case 'new':
        return 'success';
      case 'good':
        return 'info';
      case 'fair':
        return 'warning';
      case 'poor':
        return 'danger';
      default:
        return 'default';
    }
  };

  return (
    <PageLayout
      title="Robotics Inventory"
      subtitle="Manage robotics components and equipment"
      action={
        <div className="flex gap-2">
          <Link to="/inventory">
            <Button variant="outline">IT Inventory</Button>
          </Link>
          <Link to="/inventory/hr">
            <Button variant="outline">HR Inventory</Button>
          </Link>
          {(isAdmin || isManager) && (
            <Button
              variant="primary"
              icon={<Plus className="w-4 h-4" />}
            >
              Add Item
            </Button>
          )}
        </div>
      }
    >
      <div className="space-y-3">
        {/* Filters */}
        <Card padding={false}>
          <CardContent className="p-3">
            <div className="filter-bar">
              <div className="filter-grow">
                <Input
                  placeholder="Search robotics inventory..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  icon={<Search className="w-4 h-4" />}
                />
              </div>
              <div className="filter-select">
                <Select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                  options={[
                    { value: 'all', label: 'All Types' },
                    { value: 'robot', label: 'Robot' },
                    { value: 'sensor', label: 'Sensor' },
                    { value: 'controller', label: 'Controller' },
                    { value: 'actuator', label: 'Actuator' },
                    { value: 'gripper', label: 'Gripper' },
                    { value: 'vision-system', label: 'Vision System' },
                    { value: 'spare-parts', label: 'Spare Parts' },
                    { value: 'tools', label: 'Tools' },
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
                onSortOrderChange={(value) => {
                  setSortOrder(value);
                  setCurrentPage(1);
                }}
                options={[
                  { value: 'createdAt', label: 'Date Created' },
                  { value: 'name', label: 'Item Name' },
                  { value: 'itemCode', label: 'Item Code' },
                  { value: 'category', label: 'Type' },
                  { value: 'status', label: 'Status' },
                  { value: 'quantity', label: 'Quantity' },
                ]}
              />
              <Button variant="outline" icon={<Download className="w-4 h-4" />}>
                Export
              </Button>
              <div className="flex rounded-lg border border-surface-border bg-surface-raised p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  className={`rounded-md p-2 ${
                    viewMode === 'grid'
                      ? 'bg-charcoal-700 text-surface-raised'
                      : 'text-charcoal-500 hover:bg-surface-muted'
                  }`}
                  aria-label="Grid view"
                  title="Grid view"
                >
                  <LayoutGrid className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  className={`rounded-md p-2 ${
                    viewMode === 'list'
                      ? 'bg-charcoal-700 text-surface-raised'
                      : 'text-charcoal-500 hover:bg-surface-muted'
                  }`}
                  aria-label="Grouped list view"
                  title="Grouped list view"
                >
                  <List className="h-4 w-4" />
                </button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Robotics Inventory Grid */}
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Spinner size="lg" />
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={Cpu}
            title="No Robotics Items Found"
            description={
              searchTerm || typeFilter !== 'all'
                ? 'Try adjusting your filters'
                : 'Get started by adding your first robotics item'
            }
            action={
              (isAdmin || isManager) && {
                label: 'Add Item',
                onClick: () => {},
              }
            }
          />
        ) : (
          <>
            {viewMode === 'list' ? (
              <GroupedInventoryList
                items={items}
                columns={[
                  {
                    key: 'item',
                    label: 'Item',
                    render: (item) => (
                      <div>
                        <p className="font-medium text-charcoal-800">{item.name}</p>
                        <p className="text-xs text-charcoal-500">{item.itemCode}</p>
                      </div>
                    ),
                  },
                  {
                    key: 'manufacturer',
                    label: 'Manufacturer / Model',
                    render: (item) =>
                      [item.manufacturer, item.model].filter(Boolean).join(' / ') || '—',
                  },
                  {
                    key: 'quantity',
                    label: 'Available / Total',
                    render: (item) => `${item.availableQuantity ?? 0} / ${item.quantity}`,
                  },
                  {
                    key: 'condition',
                    label: 'Condition',
                    render: (item) => (
                      <Badge variant={getConditionColor(item.condition)} size="sm">
                        {item.condition}
                      </Badge>
                    ),
                  },
                  {
                    key: 'location',
                    label: 'Location',
                    render: (item) => item.location || item.lab || '—',
                  },
                ]}
              />
            ) : (
            <div className="content-grid">
              {items.map((item) => (
                <Card
                  key={item._id}
                  className="hover:shadow-card-hover transition-shadow"
                >
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between mb-4">
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-primary-100 rounded-lg">
                          <Cpu className="w-6 h-6 text-primary-600" />
                        </div>
                        <div>
                          <h3 className="font-semibold text-charcoal-800">
                            {item.name}
                          </h3>
                          <p className="text-sm text-charcoal-500">{item.category}</p>
                        </div>
                      </div>
                      <Badge
                        variant={getConditionColor(item.condition)}
                        size="sm"
                      >
                        {item.condition}
                      </Badge>
                    </div>

                    <div className="space-y-2 mb-4">
                      {item.manufacturer && (
                        <div className="text-sm">
                          <span className="text-charcoal-500">Manufacturer: </span>
                          <span className="font-semibold text-charcoal-800">
                            {item.manufacturer}
                          </span>
                        </div>
                      )}
                      {item.model && (
                        <div className="text-sm">
                          <span className="text-charcoal-500">Model: </span>
                          <span className="font-semibold text-charcoal-800">
                            {item.model}
                          </span>
                        </div>
                      )}
                      <div className="text-sm">
                        <span className="text-charcoal-500">Quantity: </span>
                        <span className="font-semibold text-charcoal-800">
                          {item.quantity}
                        </span>
                      </div>
                      {item.location && (
                        <div className="text-sm">
                          <span className="text-charcoal-500">Location: </span>
                          <span className="font-semibold text-charcoal-800">
                            {item.location}
                          </span>
                        </div>
                      )}
                    </div>

                    {(isAdmin || isManager) && (
                      <Button
                        variant="outline"
                        size="sm"
                        icon={<Edit className="w-4 h-4" />}
                      >
                        Edit
                      </Button>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
            )}

            {viewMode === 'grid' && totalPages > 1 && (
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
    </PageLayout>
  );
}
