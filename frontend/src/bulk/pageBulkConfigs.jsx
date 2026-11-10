import { Trash2, RefreshCw, Package, UserCog, GitBranch, FileDown, Edit3 } from 'lucide-react';
import { summarizeByField } from '@/utils/bulkOperations';

export function createInventoryBulkConfig({ inventoryAPI, onComplete }) {
  return {
    presets: [
      {
        id: 'low-stock',
        label: 'Low stock (all filters)',
        hint: 'Select items at or below minimum stock across current search/filter',
        scope: 'allMatching',
        match: (item) => item.quantity > 0 && item.quantity <= item.minStockLevel,
      },
      {
        id: 'out-stock',
        label: 'Out of stock',
        scope: 'allMatching',
        match: (item) => item.quantity === 0,
      },
      {
        id: 'in-stock',
        label: 'Healthy stock',
        scope: 'page',
        match: (item) => item.quantity > item.minStockLevel,
      },
    ],
    summarizeSelection: (items) =>
      summarizeByField(
        items,
        (item) => {
          if (item.quantity === 0) return 'out';
          if (item.quantity <= item.minStockLevel) return 'low';
          return 'ok';
        },
        { out: 'Out of stock', low: 'Low stock', ok: 'Healthy' }
      ),
    actions: [
      {
        id: 'set-category',
        label: 'Change category',
        variant: 'outline',
        icon: <Package className="h-4 w-4" />,
        description: 'Updates category for all eligible selected inventory items.',
        canApply: () => true,
        fields: [
          {
            key: 'category',
            label: 'New category',
            type: 'select',
            defaultValue: 'hardware',
            options: [
              { value: 'hardware', label: 'Hardware' },
              { value: 'software', label: 'Software' },
              { value: 'accessories', label: 'Accessories' },
              { value: 'consumables', label: 'Consumables' },
            ],
          },
        ],
        run: (item, config) =>
          inventoryAPI.update(item._id, { category: config.category }),
        onComplete,
      },
      {
        id: 'set-min-level',
        label: 'Set min stock',
        variant: 'outline',
        description: 'Sets the same minimum stock level for eligible items.',
        recommend: (selected, eligible) =>
          eligible.some((i) => i.quantity <= i.minStockLevel),
        canApply: () => true,
        fields: [
          {
            key: 'minStockLevel',
            label: 'Minimum stock level',
            type: 'number',
            defaultValue: 5,
            min: 0,
          },
        ],
        run: (item, config) =>
          inventoryAPI.update(item._id, {
            minStockLevel: Number(config.minStockLevel) || 0,
          }),
        onComplete,
      },
      {
        id: 'delete',
        label: 'Delete',
        variant: 'danger',
        icon: <Trash2 className="h-4 w-4" />,
        description: 'Permanently deletes eligible inventory records. Individual assets can always be deleted. Bulk items require zero quantity.',
        canApply: (item) => {
          // Individual assets can always be deleted
          if (item.trackingMode === 'individual') return true;
          // Bulk items require zero quantity
          return item.quantity === 0;
        },
        getSkipReason: (item) => {
          if (item.trackingMode === 'individual') return 'Not eligible';
          return item.quantity > 0
            ? 'Item still has stock — zero quantity before delete'
            : 'Not eligible';
        },
        run: (item) => inventoryAPI.delete(item._id, { retiredReason: 'Bulk delete operation' }),
        onComplete,
      },
    ],
  };
}

export function createSystemsBulkConfig({ systemsAPI, onComplete }) {
  return {
    presets: [
      {
        id: 'unassigned',
        label: 'Unassigned systems',
        scope: 'allMatching',
        match: (system) => !system.assignedTo,
      },
      {
        id: 'maintenance',
        label: 'In maintenance',
        scope: 'allMatching',
        match: (system) => system.status === 'maintenance',
      },
      {
        id: 'active',
        label: 'Active systems',
        scope: 'page',
        match: (system) => system.status === 'active',
      },
    ],
    summarizeSelection: (items) =>
      summarizeByField(items, (s) => s.status, {
        active: 'Active',
        inactive: 'Inactive',
        maintenance: 'Maintenance',
        retired: 'Retired',
        pending: 'Pending',
      }),
    actions: [
      {
        id: 'activate',
        label: 'Mark active',
        variant: 'outline',
        icon: <RefreshCw className="h-4 w-4" />,
        description: 'Sets eligible systems to active status.',
        recommend: (_, eligible) => eligible.some((s) => s.status !== 'active'),
        canApply: (system) => system.status !== 'active',
        getSkipReason: (system) => `Already ${system.status}`,
        run: (system) => systemsAPI.update(system._id, { status: 'active' }),
        onComplete,
      },
      {
        id: 'maintenance',
        label: 'Send to maintenance',
        variant: 'outline',
        description: 'Moves eligible systems into maintenance status.',
        recommend: (_, eligible) => eligible.some((s) => s.status === 'active'),
        canApply: (system) => system.status === 'active' || system.status === 'inactive',
        getSkipReason: (system) => `Cannot move ${system.status} system to maintenance`,
        run: (system) => systemsAPI.update(system._id, { status: 'maintenance' }),
        onComplete,
      },
      {
        id: 'retire',
        label: 'Retire',
        variant: 'outline',
        description: 'Retires eligible systems (best for inactive/maintenance items).',
        canApply: (system) => system.status !== 'retired',
        getSkipReason: () => 'Already retired',
        run: (system) => systemsAPI.update(system._id, { status: 'retired' }),
        onComplete,
      },
      {
        id: 'delete',
        label: 'Delete',
        variant: 'danger',
        icon: <Trash2 className="h-4 w-4" />,
        description: 'Deletes systems that are not assigned to users.',
        canApply: (system) => !system.assignedTo,
        getSkipReason: () => 'Assigned systems must be unassigned first',
        run: (system) => systemsAPI.delete(system._id),
        onComplete,
      },
    ],
  };
}

export function createUsersBulkConfig({ usersAPI, onComplete, currentUserId }) {
  return {
    presets: [
      {
        id: 'admins',
        label: 'Admins',
        scope: 'allMatching',
        match: (user) => user.role === 'admin',
      },
      {
        id: 'managers',
        label: 'Managers',
        scope: 'allMatching',
        match: (user) => user.role === 'manager',
      },
      {
        id: 'standard-users',
        label: 'Standard users',
        scope: 'allMatching',
        match: (user) => user.role === 'user',
      },
    ],
    summarizeSelection: (items) =>
      summarizeByField(items, (u) => u.role, {
        admin: 'Admin',
        manager: 'Manager',
        user: 'User',
      }),
    actions: [
      {
        id: 'set-role',
        label: 'Change role',
        variant: 'outline',
        icon: <UserCog className="h-4 w-4" />,
        description: 'Updates role for eligible users.',
        canApply: (user) => user._id !== currentUserId,
        getSkipReason: () => 'You cannot change your own role in bulk',
        fields: [
          {
            key: 'role',
            label: 'New role',
            type: 'select',
            defaultValue: 'user',
            options: [
              { value: 'user', label: 'User' },
              { value: 'manager', label: 'Manager' },
              { value: 'admin', label: 'Admin' },
            ],
          },
        ],
        run: (user, config) => usersAPI.update(user._id, { role: config.role }),
        onComplete,
      },
      {
        id: 'delete',
        label: 'Delete users',
        variant: 'danger',
        icon: <Trash2 className="h-4 w-4" />,
        description: 'Deletes eligible user accounts.',
        canApply: (user) => user._id !== currentUserId && user.role !== 'admin',
        getSkipReason: (user) =>
          user._id === currentUserId
            ? 'Cannot delete your own account'
            : 'Admin accounts are protected from bulk delete',
        run: (user) => usersAPI.delete(user._id),
        onComplete,
      },
    ],
  };
}

export function createAllocationsBulkConfig({ allocationsAPI, onComplete }) {
  return {
    presets: [
      {
        id: 'active',
        label: 'Active allocations',
        scope: 'allMatching',
        match: (a) => a.status === 'active',
      },
      {
        id: 'overdue',
        label: 'Overdue',
        scope: 'allMatching',
        match: (a) => a.status === 'overdue',
      },
      {
        id: 'returned',
        label: 'Returned',
        scope: 'page',
        match: (a) => a.status === 'returned',
      },
    ],
    summarizeSelection: (items) =>
      summarizeByField(items, (a) => a.status, {
        active: 'Active',
        overdue: 'Overdue',
        returned: 'Returned',
        cancelled: 'Cancelled',
      }),
    actions: [
      {
        id: 'return',
        label: 'Return items',
        variant: 'outline',
        icon: <GitBranch className="h-4 w-4" />,
        description: 'Marks active/overdue allocations as returned.',
        recommend: (_, eligible) => eligible.length > 0,
        canApply: (a) => a.status === 'active' || a.status === 'overdue',
        getSkipReason: (a) => `Status is ${a.status}`,
        run: (a) =>
          allocationsAPI.returnItem(a._id, {
            returnNotes: 'Bulk return from smart actions',
            condition: 'good',
          }),
        onComplete,
      },
      {
        id: 'cancel',
        label: 'Cancel',
        variant: 'outline',
        description: 'Cancels active allocations without deleting history.',
        canApply: (a) => a.status === 'active' || a.status === 'overdue',
        getSkipReason: (a) => `Only active/overdue can be cancelled (${a.status})`,
        run: (a) => allocationsAPI.update(a._id, { status: 'cancelled' }),
        onComplete,
      },
      {
        id: 'bulk-status-update',
        label: 'Bulk Status Update',
        variant: 'outline',
        icon: <Edit3 className="h-4 w-4" />,
        description: 'Update status for multiple allocations at once with optional notes.',
        canApply: () => true,
        runOnce: true,
        fields: [
          {
            key: 'status',
            label: 'New Status',
            type: 'select',
            defaultValue: 'active',
            options: [
              { value: 'active', label: 'Active' },
              { value: 'returned', label: 'Returned' },
              { value: 'cancelled', label: 'Cancelled' },
              { value: 'overdue', label: 'Overdue' },
            ],
          },
        ],
        run: async (items, config) => {
          const ids = items.map(item => item._id);
          const updates = {
            status: config.status,
          };
          await allocationsAPI.bulkUpdate(ids, updates);
          return Promise.resolve();
        },
        onComplete,
      },
      {
        id: 'bulk-export',
        label: 'Bulk Export',
        variant: 'outline',
        icon: <FileDown className="h-4 w-4" />,
        description: 'Export selected allocations to CSV file.',
        canApply: () => true,
        runOnce: true,
        run: async (items) => {
          try {
            const ids = items.map(item => item._id);
            const response = await allocationsAPI.bulkExport(ids);
            const url = URL.createObjectURL(response.data);
            const link = document.createElement('a');
            link.href = url;
            link.download = `allocations-export-${new Date().toISOString().split('T')[0]}.csv`;
            link.click();
            URL.revokeObjectURL(url);
            // Return success for all items
            return Promise.resolve();
          } catch (error) {
            // Propagate error to bulk panel
            throw new Error(error.response?.data?.msg || error.message || 'Export failed');
          }
        },
        onComplete,
      },
      {
        id: 'delete',
        label: 'Delete',
        variant: 'danger',
        icon: <Trash2 className="h-4 w-4" />,
        description:
          'Deletes selected allocations and frees any assigned inventory/systems.',
        canApply: () => true,
        runOnce: true,
        run: async (items) => {
          const ids = items.map((item) => item._id);
          const response = await allocationsAPI.bulkDelete(ids);
          const result = response.data || {};
          if (result.errors?.length) {
            throw new Error(
              result.errors.map((error) => error.message).join('; ') ||
                'Some allocations could not be deleted'
            );
          }
          if (!result.deleted && result.skipped?.length) {
            throw new Error(
              result.skipped.map((row) => row.reason).join('; ') ||
                'No allocations were deleted'
            );
          }
        },
        onComplete,
      },
    ],
  };
}
