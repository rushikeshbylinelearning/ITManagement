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
  Modal,
  Textarea,
  GroupedInventoryList,
} from '@/components/ui';
import {
  Package,
  Plus,
  Search,
  Edit,
  Users,
  Download,
  LayoutGrid,
  List,
} from 'lucide-react';
import { hrInventoryAPI } from '@/services/api';
import { useAuth } from '@/contexts/AuthContext';
import { fetchAllPages } from '@/utils/fetchAllPages';

export function HRInventoryPage() {
  const { isAdmin, isManager } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState('desc');
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [viewMode, setViewMode] = useState('grid');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [selectedItem, setSelectedItem] = useState(null);
  const itemsPerPage = 20;

  useEffect(() => {
    loadHRInventory();
  }, [currentPage, searchTerm, statusFilter, sortBy, sortOrder, viewMode]);

  const loadHRInventory = async () => {
    try {
      setLoading(true);
      const params = {
        search: searchTerm,
        status: statusFilter !== 'all' ? statusFilter : undefined,
        sortBy,
        sortOrder,
      };

      if (viewMode === 'list') {
        setItems(await fetchAllPages(hrInventoryAPI.getAll, params));
        setTotalPages(1);
      } else {
        const response = await hrInventoryAPI.getAll({
          ...params,
          page: currentPage,
          limit: itemsPerPage,
        });
        setItems(response.data.items || []);
        setTotalPages(response.data.pagination?.pages || 1);
      }
    } catch (error) {
      console.error('Failed to load HR inventory:', error);
    } finally {
      setLoading(false);
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'available':
        return 'success';
      case 'out-of-stock':
        return 'danger';
      case 'low-stock':
        return 'warning';
      default:
        return 'default';
    }
  };

  return (
    <PageLayout
      title="HR Inventory"
      subtitle="Manage HR-related inventory items"
      action={
        <div className="flex gap-2">
          <Link to="/inventory">
            <Button variant="outline">IT Inventory</Button>
          </Link>
          <Link to="/inventory/robotics">
            <Button variant="outline">Robotics</Button>
          </Link>
          {(isAdmin || isManager) && (
            <Button
              variant="primary"
              icon={<Plus className="w-4 h-4" />}
              onClick={() => setShowCreateModal(true)}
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
                  placeholder="Search HR inventory..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  icon={<Search className="w-4 h-4" />}
                />
              </div>
              <div className="filter-select">
                <Select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  options={[
                    { value: 'all', label: 'All Status' },
                    { value: 'available', label: 'Available' },
                    { value: 'low-stock', label: 'Low Stock' },
                    { value: 'out-of-stock', label: 'Out of Stock' },
                    { value: 'discontinued', label: 'Discontinued' },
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

        {/* HR Inventory Grid */}
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Spinner size="lg" />
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No HR Inventory Items Found"
            description={
              searchTerm || statusFilter !== 'all'
                ? 'Try adjusting your filters'
                : 'Get started by adding your first HR inventory item'
            }
            action={
              (isAdmin || isManager) && {
                label: 'Add Item',
                onClick: () => setShowCreateModal(true),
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
                    key: 'subcategory',
                    label: 'Type',
                    render: (item) => item.subcategory || '—',
                  },
                  {
                    key: 'quantity',
                    label: 'Available / Total',
                    render: (item) => `${item.availableQuantity ?? 0} / ${item.quantity}`,
                  },
                  {
                    key: 'condition',
                    label: 'Condition',
                    render: (item) => item.condition || '—',
                  },
                  {
                    key: 'status',
                    label: 'Status',
                    render: (item) => (
                      <Badge variant={getStatusColor(item.status)} size="sm">
                        {item.status}
                      </Badge>
                    ),
                  },
                  {
                    key: 'location',
                    label: 'Location',
                    render: (item) => item.location || item.storage || '—',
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
                        <div className="p-2 bg-info-100 rounded-lg">
                          <Users className="w-6 h-6 text-info-600" />
                        </div>
                        <div>
                          <h3 className="font-semibold text-charcoal-800">
                            {item.name}
                          </h3>
                          <p className="text-sm text-charcoal-500">
                            {item.itemCode}
                          </p>
                        </div>
                      </div>
                      <Badge variant={getStatusColor(item.status)} size="sm">
                        {item.status}
                      </Badge>
                    </div>

                    <div className="space-y-2 mb-4">
                      {item.availableQuantity !== undefined && (
                        <div className="text-sm">
                          <span className="text-charcoal-500">Available: </span>
                          <span className="font-semibold text-charcoal-800">
                            {item.availableQuantity} / {item.quantity}
                          </span>
                        </div>
                      )}
                      {item.category && (
                        <div className="text-sm">
                          <span className="text-charcoal-500">Category: </span>
                          <span className="font-semibold text-charcoal-800">
                            {item.category}
                          </span>
                        </div>
                      )}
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
                        onClick={() => {
                          setSelectedItem(item);
                          setShowEditModal(true);
                        }}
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

      {/* Modals would go here - simplified for brevity */}
    </PageLayout>
  );
}
