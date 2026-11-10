import { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate, Link } from 'react-router-dom';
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
  Modal,
  Textarea,
  IntelligentBulkPanel,
  SelectableCheckbox,
  GroupedInventoryList,
} from '@/components/ui';
import { useBulkSelection } from '@/hooks/useBulkSelection';
import { createInventoryBulkConfig } from '@/bulk/pageBulkConfigs';
import { fetchAllPages } from '@/utils/fetchAllPages';
import {
  Package,
  Plus,
  Search,
  Edit,
  AlertCircle,
  TrendingDown,
  Download,
  Trash2,
  Upload,
  FileSpreadsheet,
  QrCode,
  Eye,
} from 'lucide-react';
import { inventoryAPI, settingsAPI } from '@/services/api';
import { useAuth } from '@/contexts/AuthContext';
import { ImportWizard } from '@/components/inventory/ImportWizard';
import { AssetFormModal } from '@/components/inventory/AssetFormModal';
import { AssetDetailModal } from '@/components/inventory/AssetDetailModal';
import { DeleteConfirmModal } from '@/components/inventory/DeleteConfirmModal';

const IT_CATEGORY_OPTIONS = [
  { value: 'CPU', label: 'CPU' },
  { value: 'Monitors', label: 'Monitors' },
  { value: 'Keyboards', label: 'Keyboards' },
  { value: 'Mouse', label: 'Mouse' },
  { value: 'Cables', label: 'Cables' },
  { value: 'UPS', label: 'UPS' },
  { value: 'Headphones', label: 'Headphones' },
  { value: 'Pen Tablets', label: 'Pen Tablets' },
  { value: 'Laptops', label: 'Laptops' },
  { value: 'NAS', label: 'NAS' },
  { value: 'Networking', label: 'Networking' },
  { value: 'Storage', label: 'Storage' },
  { value: 'Printers', label: 'Printers' },
  { value: 'Accessories', label: 'Accessories' },
  { value: 'Consumables', label: 'Consumables' },
  { value: 'Other', label: 'Other' },
];

const getITInventoryCategory = (item) => {
  const text = `${item.category || ''} ${item.name || ''}`.toLowerCase();
  if (text.includes('cpu') || text.includes('cabinet')) return 'CPU';
  if (text.includes('monitor')) return 'Monitors';
  if (text.includes('keyboard')) return 'Keyboards';
  if (text.includes('mouse')) return 'Mouse';
  if (text.includes('cable')) return 'Cables';
  if (text.includes('headphone') || text.includes('headset')) return 'Headphones';
  if (text.includes('pen tab')) return 'Pen Tablets';
  if (text.includes('laptop')) return 'Laptops';
  if (text.includes('ups')) return 'UPS';
  if (text.includes('nas')) return 'NAS';
  return item.category || 'Uncategorized';
};

export function InventoryPage() {
  const navigate = useNavigate();
  const { isAdmin, isManager } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [deviceTypeFilter, setDeviceTypeFilter] = useState('all');
  const [deviceTypeOptions, setDeviceTypeOptions] = useState([]);
  const [assetStatusFilter, setAssetStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState('desc');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showImportWizard, setShowImportWizard] = useState(false);
  const [showAssetDetail, setShowAssetDetail] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [selectedItem, setSelectedItem] = useState(null);
  const [itemHasHistory, setItemHasHistory] = useState(false);
  const bulkResetKey = `${searchTerm}-${categoryFilter}`;
  const selection = useBulkSelection(items, (item) => item._id, bulkResetKey);
  const { toggle, isSelected } = selection;

  const loadInventory = useCallback(async () => {
    try {
      setLoading(true);
      const params = {
        search: searchTerm,
        category: categoryFilter !== 'all' ? categoryFilter : undefined,
        deviceType: deviceTypeFilter !== 'all' ? deviceTypeFilter : undefined,
        assetStatus: assetStatusFilter !== 'all' ? assetStatusFilter : undefined,
        sortBy,
        sortOrder,
      };

      // Always load all items for list view
      setItems(await fetchAllPages(inventoryAPI.getAll, params));
    } catch (error) {
      console.error('Failed to load inventory:', error);
    } finally {
      setLoading(false);
    }
  }, [searchTerm, categoryFilter, deviceTypeFilter, assetStatusFilter, sortBy, sortOrder]);

  const bulkConfig = useMemo(
    () => createInventoryBulkConfig({ inventoryAPI, onComplete: loadInventory }),
    [loadInventory]
  );

  const fetchAllMatchingInventory = useCallback(async () => {
    const response = await inventoryAPI.getAll({
      page: 1,
      limit: 500,
      search: searchTerm,
      category: categoryFilter !== 'all' ? categoryFilter : undefined,
      deviceType: deviceTypeFilter !== 'all' ? deviceTypeFilter : undefined,
      assetStatus: assetStatusFilter !== 'all' ? assetStatusFilter : undefined,
      sortBy,
      sortOrder,
    });
    return response.data.items || [];
  }, [searchTerm, categoryFilter, deviceTypeFilter, assetStatusFilter, sortBy, sortOrder]);

  useEffect(() => {
    const loadDeviceTypes = async () => {
      try {
        const response = await settingsAPI.getDeviceTypes();
        setDeviceTypeOptions(response.data?.deviceTypes || []);
      } catch (error) {
        console.error('Failed to load device types from settings:', error);
      }
    };
    loadDeviceTypes();
  }, []);

  useEffect(() => {
    loadInventory();
  }, [loadInventory]);

  const handleCreateItem = () => {
    setShowCreateModal(true);
  };

  const handleEditItem = (item) => {
    setSelectedItem(item);
    setShowEditModal(true);
  };

  const handleExportCSV = async () => {
    try {
      const response = await inventoryAPI.exportCSV();
      const blob = new Blob([response.data], { type: 'text/csv' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `inventory_${new Date().toISOString().split('T')[0]}.csv`;
      link.click();
    } catch (error) {
      console.error('Failed to export CSV:', error);
    }
  };

  const handleExportExcel = async () => {
    try {
      const response = await inventoryAPI.exportExcel();
      const blob = new Blob([response.data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `inventory_export_${new Date().toISOString().split('T')[0]}.xlsx`;
      link.click();
    } catch (error) {
      console.error('Failed to export Excel:', error);
    }
  };

  const handleDeleteItem = async (itemId, payload) => {
    try {
      await inventoryAPI.delete(itemId, payload);
      loadInventory();
    } catch (error) {
      console.error('Failed to delete item:', error);
      throw error;
    }
  };

  const handleViewDetails = (item) => {
    setSelectedItem(item);
    setShowAssetDetail(true);
  };

  const handleConfirmDelete = async (item) => {
    try {
      // Check allocation history before showing modal
      const response = await inventoryAPI.checkAllocationHistory(item._id);
      setItemHasHistory(response.data.hasHistory);
      setSelectedItem(item);
      setShowDeleteConfirm(true);
    } catch (error) {
      console.error('Failed to check allocation history:', error);
      // If check fails, assume no history and proceed
      setItemHasHistory(false);
      setSelectedItem(item);
      setShowDeleteConfirm(true);
    }
  };

  const getStockStatus = (item) => {
    // Individual assets use assetStatus
    if (item.trackingMode === 'individual' && item.assetStatus) {
      const variantMap = {
        Available: 'success',
        Allocated: 'info',
        'Under Repair': 'warning',
        Damaged: 'danger',
        Retired: 'default',
      };
      return { label: item.assetStatus, variant: variantMap[item.assetStatus] || 'default' };
    }
    // Bulk items use quantity-based status
    if (item.quantity === 0) return { label: 'Out of Stock', variant: 'danger' };
    if (item.quantity <= item.minStockLevel)
      return { label: 'Low Stock', variant: 'warning' };
    return { label: 'In Stock', variant: 'success' };
  };

  return (
    <PageLayout
      title="IT Inventory"
      subtitle="Manage IT devices, accessories, and stock levels"
      action={
        <div className="flex gap-2">
          <Link to="/inventory/hr">
            <Button variant="outline">HR Inventory</Button>
          </Link>
          <Link to="/inventory/robotics">
            <Button variant="outline">Robotics</Button>
          </Link>
          {(isAdmin || isManager) && (
            <Button
              variant="primary"
              icon={<Plus className="w-4 h-4" />}
              onClick={handleCreateItem}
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
                  placeholder="Search inventory..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  icon={<Search className="w-4 h-4" />}
                />
              </div>
              <div className="filter-select">
                <Select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  options={[
                    { value: 'all', label: 'All Categories' },
                    ...IT_CATEGORY_OPTIONS,
                  ]}
                />
              </div>
              <div className="filter-select">
                <Select
                  value={deviceTypeFilter}
                  onChange={(e) => setDeviceTypeFilter(e.target.value)}
                  placeholder=""
                  options={[
                    { value: 'all', label: 'All Device Types' },
                    ...deviceTypeOptions.map((dt) => ({
                      value: dt.name,
                      label: `${dt.icon ? `${dt.icon} ` : ''}${dt.name}`,
                    })),
                  ]}
                />
              </div>
              <div className="filter-select">
                <Select
                  value={assetStatusFilter}
                  onChange={(e) => setAssetStatusFilter(e.target.value)}
                  placeholder=""
                  options={[
                    { value: 'all', label: 'All Statuses' },
                    { value: 'Available', label: 'Available' },
                    { value: 'Allocated', label: 'Allocated' },
                    { value: 'Under Repair', label: 'Under Repair' },
                    { value: 'Damaged', label: 'Damaged' },
                    { value: 'Retired', label: 'Retired' },
                  ]}
                />
              </div>
              <SortControls
                sortBy={sortBy}
                sortOrder={sortOrder}
                onSortByChange={(value) => setSortBy(value)}
                onSortOrderChange={(value) => setSortOrder(value)}
                options={[
                  { value: 'createdAt', label: 'Date Created' },
                  { value: 'name', label: 'Item Name' },
                  { value: 'itemCode', label: 'Item Code' },
                  { value: 'category', label: 'Category' },
                  { value: 'status', label: 'Status' },
                  { value: 'quantity', label: 'Quantity' },
                  { value: 'bylineDeviceId', label: 'Byline ID' },
                  { value: 'deviceType', label: 'Device Type' },
                  { value: 'brand', label: 'Make' },
                ]}
              />
              {(isAdmin || isManager) && (
                <>
                  <Button
                    variant="outline"
                    icon={<Upload className="w-4 h-4" />}
                    onClick={() => setShowImportWizard(true)}
                  >
                    Import Excel
                  </Button>
                  <Button
                    variant="outline"
                    icon={<FileSpreadsheet className="w-4 h-4" />}
                    onClick={handleExportExcel}
                  >
                    Export Excel
                  </Button>
                </>
              )}
              <Button
                variant="outline"
                icon={<Download className="w-4 h-4" />}
                onClick={handleExportCSV}
              >
                Export CSV
              </Button>
            </div>
          </CardContent>
        </Card>

        {(isAdmin || isManager) && (
          <IntelligentBulkPanel
            canManage={isAdmin || isManager}
            visibleItems={items}
            getItemId={(item) => item._id}
            getItemLabel={(item) => item.name}
            selection={selection}
            presets={bulkConfig.presets}
            actions={bulkConfig.actions}
            summarizeSelection={bulkConfig.summarizeSelection}
            fetchAllMatching={fetchAllMatchingInventory}
          />
        )}

        {/* Inventory Grid */}
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Spinner size="lg" />
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={Package}
            title="No Inventory Items Found"
            description={
              searchTerm || categoryFilter !== 'all'
                ? 'Try adjusting your filters'
                : 'Get started by adding your first inventory item'
            }
            action={
              (isAdmin || isManager) && {
                label: 'Add Item',
                onClick: handleCreateItem,
              }
            }
          />
        ) : (
          <GroupedInventoryList
            items={items}
            getCategory={getITInventoryCategory}
            columns={[
              {
                key: 'item',
                label: 'Item',
                render: (item) => (
                  <div>
                    <p className="font-medium text-charcoal-800">{item.name}</p>
                    <p className="text-xs text-charcoal-500">
                      {item.bylineDeviceId || item.itemCode}
                    </p>
                  </div>
                ),
              },
              {
                key: 'device',
                label: 'Device Type',
                render: (item) =>
                  item.deviceType || item.category || '—',
              },
              {
                key: 'brand',
                label: 'Brand / Model',
                render: (item) =>
                  [item.brand, item.model].filter(Boolean).join(' / ') || '—',
              },
              {
                key: 'serial',
                label: 'Serial Number',
                render: (item) =>
                  item.serialNumber ||
                  item.specifications?.['Source Serial Number'] ||
                  '—',
              },
              {
                key: 'stock',
                label: 'Status',
                render: (item) => (
                  <Badge variant={getStockStatus(item).variant} size="sm">
                    {getStockStatus(item).label}
                  </Badge>
                ),
              },
              {
                key: 'assignment',
                label: 'Assignment',
                render: (item) => (
                  <div>
                    <Badge
                      variant={item.assignment ? 'info' : 'default'}
                      size="sm"
                    >
                      {item.assignment ? 'Assigned' : 'Unassigned'}
                    </Badge>
                    {item.assignment && (
                      <p className="mt-1 text-xs text-charcoal-500">
                        {item.assignment.allocatedToName}
                        {item.assignment.allocatedTo?.referenceCode
                          ? ` (${item.assignment.allocatedTo.referenceCode})`
                          : ''}
                      </p>
                    )}
                  </div>
                ),
              },
              {
                key: 'actions',
                label: 'Actions',
                cellClassName: 'whitespace-normal',
                render: (item) =>
                  (isAdmin || isManager) ? (
                    <div className="flex flex-wrap gap-2">
                      {item.trackingMode === 'individual' && (
                        <Button
                          variant="outline"
                          size="sm"
                          leftIcon={<Eye className="h-4 w-4" />}
                          onClick={() => handleViewDetails(item)}
                        >
                          View
                        </Button>
                      )}
                      <Button
                        variant="outline"
                        size="sm"
                        leftIcon={<Edit className="h-4 w-4" />}
                        onClick={() => handleEditItem(item)}
                      >
                        Edit
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        leftIcon={<Trash2 className="h-4 w-4" />}
                        onClick={() => handleConfirmDelete(item)}
                      >
                        Delete
                      </Button>
                    </div>
                  ) : (
                    '—'
                  ),
              },
            ]}
          />
        )}
      </div>

      {/* Create Modal */}
      {showCreateModal && (
        <AssetFormModal
          isOpen={showCreateModal}
          onClose={() => setShowCreateModal(false)}
          onSuccess={() => {
            setShowCreateModal(false);
            loadInventory();
          }}
        />
      )}

      {/* Edit Modal */}
      {showEditModal && selectedItem && (
        selectedItem.trackingMode === 'individual' ? (
          <AssetFormModal
            isOpen={showEditModal}
            item={selectedItem}
            onClose={() => {
              setShowEditModal(false);
              setSelectedItem(null);
            }}
            onSuccess={() => {
              setShowEditModal(false);
              setSelectedItem(null);
              loadInventory();
            }}
          />
        ) : (
          <EditInventoryModal
            item={selectedItem}
            onClose={() => {
              setShowEditModal(false);
              setSelectedItem(null);
            }}
            onSuccess={() => {
              setShowEditModal(false);
              setSelectedItem(null);
              loadInventory();
            }}
            onDelete={async () => {
              await handleConfirmDelete(selectedItem);
              setShowEditModal(false);
              setSelectedItem(null);
            }}
          />
        )
      )}

      {/* Import Wizard */}
      {showImportWizard && (
        <ImportWizard
          isOpen={showImportWizard}
          onClose={() => setShowImportWizard(false)}
          onSuccess={() => {
            setShowImportWizard(false);
            loadInventory();
          }}
        />
      )}

      {/* Asset Detail Modal */}
      {showAssetDetail && selectedItem && (
        <AssetDetailModal
          isOpen={showAssetDetail}
          item={selectedItem}
          onClose={() => {
            setShowAssetDetail(false);
            setSelectedItem(null);
          }}
          onEdit={(item) => {
            setSelectedItem(item);
            setShowAssetDetail(false);
            setShowEditModal(true);
          }}
          onRefresh={() => {
            loadInventory();
            // Refresh the selected item
            inventoryAPI.getById(selectedItem._id).then((response) => {
              setSelectedItem(response.data.item);
            });
          }}
        />
      )}

      {/* Delete Confirmation Modal */}
      {showDeleteConfirm && selectedItem && (
        <DeleteConfirmModal
          isOpen={showDeleteConfirm}
          item={selectedItem}
          hasHistory={itemHasHistory}
          onClose={() => {
            setShowDeleteConfirm(false);
            setSelectedItem(null);
            setItemHasHistory(false);
          }}
          onConfirm={handleDeleteItem}
        />
      )}
    </PageLayout>
  );
}

// Create Inventory Modal
function CreateInventoryModal({ onClose, onSuccess }) {
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    category: 'CPU',
    quantity: 0,
    minStockLevel: 5,
    location: '',
    unitPrice: 0,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      await inventoryAPI.create(formData);
      onSuccess();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create item');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal isOpen={true} onClose={onClose} title="Add Inventory Item" size="lg">
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="bg-danger-50 border border-danger-200 text-danger-700 px-4 py-3 rounded">
            {error}
          </div>
        )}

        <Input
          label="Item Name"
          value={formData.name}
          onChange={(e) => setFormData({ ...formData, name: e.target.value })}
          required
        />

        <Textarea
          label="Description"
          value={formData.description}
          onChange={(e) =>
            setFormData({ ...formData, description: e.target.value })
          }
          rows={3}
        />

        <Select
          label="Category"
          value={formData.category}
          onChange={(e) =>
            setFormData({ ...formData, category: e.target.value })
          }
          options={[
            ...IT_CATEGORY_OPTIONS,
          ]}
        />

        <div className="grid grid-cols-2 gap-4">
          <Input
            label="Quantity"
            type="number"
            value={formData.quantity}
            onChange={(e) =>
              setFormData({ ...formData, quantity: parseInt(e.target.value) })
            }
            required
            min="0"
          />

          <Input
            label="Min Stock Level"
            type="number"
            value={formData.minStockLevel}
            onChange={(e) =>
              setFormData({
                ...formData,
                minStockLevel: parseInt(e.target.value),
              })
            }
            required
            min="0"
          />
        </div>

        <Input
          label="Location"
          value={formData.location}
          onChange={(e) =>
            setFormData({ ...formData, location: e.target.value })
          }
        />

        <Input
          label="Unit Price"
          type="number"
          value={formData.unitPrice}
          onChange={(e) =>
            setFormData({ ...formData, unitPrice: parseFloat(e.target.value) })
          }
          min="0"
          step="0.01"
        />

        <div className="flex gap-3 justify-end pt-4">
          <Button variant="outline" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={loading}>
            Add Item
          </Button>
        </div>
      </form>
    </Modal>
  );
}

// Edit Inventory Modal
function EditInventoryModal({ item, onClose, onSuccess, onDelete }) {
  const [formData, setFormData] = useState({
    name: item.name,
    description: item.description || '',
    category: item.category,
    quantity: item.quantity,
    minStockLevel: item.minStockLevel,
    location: item.location || '',
    unitPrice: item.unitPrice || 0,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      await inventoryAPI.update(item._id, formData);
      onSuccess();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update item');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal isOpen={true} onClose={onClose} title="Edit Inventory Item" size="lg">
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="bg-danger-50 border border-danger-200 text-danger-700 px-4 py-3 rounded">
            {error}
          </div>
        )}

        <Input
          label="Item Name"
          value={formData.name}
          onChange={(e) => setFormData({ ...formData, name: e.target.value })}
          required
        />

        <Textarea
          label="Description"
          value={formData.description}
          onChange={(e) =>
            setFormData({ ...formData, description: e.target.value })
          }
          rows={3}
        />

        <Select
          label="Category"
          value={formData.category}
          onChange={(e) =>
            setFormData({ ...formData, category: e.target.value })
          }
          options={[
            ...IT_CATEGORY_OPTIONS,
          ]}
        />

        <div className="grid grid-cols-2 gap-4">
          <Input
            label="Quantity"
            type="number"
            value={formData.quantity}
            onChange={(e) =>
              setFormData({ ...formData, quantity: parseInt(e.target.value) })
            }
            required
            min="0"
          />

          <Input
            label="Min Stock Level"
            type="number"
            value={formData.minStockLevel}
            onChange={(e) =>
              setFormData({
                ...formData,
                minStockLevel: parseInt(e.target.value),
              })
            }
            required
            min="0"
          />
        </div>

        <Input
          label="Location"
          value={formData.location}
          onChange={(e) =>
            setFormData({ ...formData, location: e.target.value })
          }
        />

        <Input
          label="Unit Price"
          type="number"
          value={formData.unitPrice}
          onChange={(e) =>
            setFormData({ ...formData, unitPrice: parseFloat(e.target.value) })
          }
          min="0"
          step="0.01"
        />

        <div className="flex flex-wrap items-center justify-between gap-3 pt-4">
          <Button
            type="button"
            variant="danger"
            disabled={loading}
            leftIcon={<Trash2 className="h-4 w-4" />}
            onClick={onDelete}
          >
            Delete
          </Button>
          <div className="flex gap-3">
            <Button variant="outline" onClick={onClose} disabled={loading}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={loading}>
              Save Changes
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
