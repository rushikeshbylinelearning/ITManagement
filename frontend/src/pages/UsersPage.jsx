import { useState, useEffect, useMemo, useCallback } from 'react';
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
  IntelligentBulkPanel,
  SelectableCheckbox,
} from '@/components/ui';
import { Users, Search, Edit, Mail, Phone, Trash2 } from 'lucide-react';
import { usersAPI } from '@/services/api';
import { useBulkSelection } from '@/hooks/useBulkSelection';
import { createUsersBulkConfig } from '@/bulk/pageBulkConfigs';
import { useAuth } from '@/contexts/AuthContext';

export function UsersPage() {
  const { isAdmin, isManager, user: currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState('desc');
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [showEditModal, setShowEditModal] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const itemsPerPage = 20;
  const bulkResetKey = `${currentPage}-${searchTerm}-${roleFilter}`;
  const selection = useBulkSelection(users, (u) => u._id, bulkResetKey);
  const { toggle, isSelected } = selection;

  const loadUsers = useCallback(async () => {
    try {
      setLoading(true);
      const response = await usersAPI.getAll({
        page: currentPage,
        limit: itemsPerPage,
        search: searchTerm,
        role: roleFilter !== 'all' ? roleFilter : undefined,
        sortBy,
        sortOrder,
      });
      setUsers(response.data.users);
      setTotalPages(response.data.pagination.pages);
    } catch (error) {
      console.error('Failed to load users:', error);
    } finally {
      setLoading(false);
    }
  }, [currentPage, searchTerm, roleFilter, sortBy, sortOrder, itemsPerPage]);

  const bulkConfig = useMemo(
    () =>
      createUsersBulkConfig({
        usersAPI,
        onComplete: loadUsers,
        currentUserId: currentUser?._id || currentUser?.id,
      }),
    [loadUsers, currentUser]
  );

  const fetchAllMatchingUsers = useCallback(async () => {
    const response = await usersAPI.getAll({
      page: 1,
      limit: 500,
      search: searchTerm,
      role: roleFilter !== 'all' ? roleFilter : undefined,
      sortBy,
      sortOrder,
    });
    return response.data.users || [];
  }, [searchTerm, roleFilter, sortBy, sortOrder]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleDeleteUser = async (user) => {
    if (!confirm(`Delete user ${user.name || user.email}?`)) return;
    try {
      await usersAPI.delete(user._id);
      loadUsers();
    } catch (error) {
      alert(error.response?.data?.message || 'Failed to delete user');
    }
  };

  const getRoleBadge = (role) => {
    switch (role) {
      case 'super_admin':
        return { variant: 'danger', label: 'Super Admin' };
      case 'admin':
        return { variant: 'danger', label: 'Admin' };
      case 'manager':
        return { variant: 'warning', label: 'Manager' };
      case 'technician':
        return { variant: 'info', label: 'Technician' };
      case 'user':
        return { variant: 'info', label: 'User' };
      case 'viewer':
        return { variant: 'default', label: 'Viewer' };
      default:
        return { variant: 'default', label: role };
    }
  };

  return (
    <PageLayout
      title="Users"
      subtitle="Manage users and permissions"
    >
      <div className="space-y-3">
        {/* Filters */}
        <Card padding={false}>
          <CardContent className="p-3">
            <div className="filter-bar">
              <div className="filter-grow">
                <Input
                  placeholder="Search users..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  icon={<Search className="w-4 h-4" />}
                />
              </div>
              <div className="filter-select">
                <Select
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                  options={[
                    { value: 'all', label: 'All Roles' },
                    { value: 'super_admin', label: 'Super Admin' },
                    { value: 'admin', label: 'Admin' },
                    { value: 'manager', label: 'Manager' },
                    { value: 'technician', label: 'Technician' },
                    { value: 'user', label: 'User' },
                    { value: 'viewer', label: 'Viewer' },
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
                  { value: 'name', label: 'Name' },
                  { value: 'email', label: 'Email' },
                  { value: 'department', label: 'Department' },
                  { value: 'role', label: 'Role' },
                ]}
              />
            </div>
          </CardContent>
        </Card>

        {isAdmin && (
          <IntelligentBulkPanel
            canManage={isAdmin}
            visibleItems={users}
            getItemId={(user) => user._id}
            getItemLabel={(user) => user.name || user.email}
            selection={selection}
            presets={bulkConfig.presets}
            actions={bulkConfig.actions}
            summarizeSelection={bulkConfig.summarizeSelection}
            fetchAllMatching={fetchAllMatchingUsers}
          />
        )}

        {/* Users Grid */}
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Spinner size="lg" />
          </div>
        ) : users.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No Users Found"
            description="Try adjusting your filters"
          />
        ) : (
          <>
            <div className="content-grid">
              {users.map((user) => {
                const roleBadge = getRoleBadge(user.role);
                return (
                  <Card key={user._id} padding={false} className="hover:shadow-card-hover transition-shadow">
                    <CardContent className="p-3.5">
                      <div className="mb-3 flex items-start justify-between gap-2">
                        {isAdmin && (
                          <SelectableCheckbox
                            checked={isSelected(user._id)}
                            onChange={() => toggle(user._id)}
                            label={`Select ${user.name || user.email}`}
                          />
                        )}
                        <Badge variant={roleBadge.variant} size="sm">
                          {roleBadge.label}
                        </Badge>
                      </div>
                      <div className="mb-3 flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <div className="shrink-0 rounded-lg bg-primary-100 p-2">
                            <Users className="h-4 w-4 text-primary-600" />
                          </div>
                          <div className="min-w-0">
                            <h3 className="truncate text-sm font-semibold text-charcoal-800">
                              {user.name || 'Unnamed user'}
                            </h3>
                            <p className="truncate text-xs text-charcoal-500">
                              {user.department}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="mb-3 space-y-1.5">
                        <div className="flex items-center gap-2 text-xs text-charcoal-500">
                          <Mail className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate" title={user.email}>{user.email}</span>
                        </div>
                        {user.phone && (
                          <div className="flex items-center gap-2 text-xs text-charcoal-500">
                            <Phone className="h-3.5 w-3.5 shrink-0" />
                            <span>{user.phone}</span>
                          </div>
                        )}
                      </div>

                      {isAdmin && (
                        <div className="flex flex-wrap gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            leftIcon={<Edit className="h-3.5 w-3.5" />}
                            onClick={() => {
                              setSelectedUser(user);
                              setShowEditModal(true);
                            }}
                          >
                            Edit
                          </Button>
                          <Button
                            variant="danger"
                            size="sm"
                            leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                            onClick={() => handleDeleteUser(user)}
                          >
                            Delete
                          </Button>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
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

      {/* Edit User Modal */}
      {showEditModal && selectedUser && isAdmin && (
        <EditUserModal
          user={selectedUser}
          onClose={() => {
            setShowEditModal(false);
            setSelectedUser(null);
          }}
          onSuccess={() => {
            setShowEditModal(false);
            setSelectedUser(null);
            loadUsers();
          }}
          onDelete={async () => {
            await handleDeleteUser(selectedUser);
            setShowEditModal(false);
            setSelectedUser(null);
          }}
        />
      )}
    </PageLayout>
  );
}

// Edit User Modal
function EditUserModal({ user, onClose, onSuccess, onDelete }) {
  const { isSuperAdmin } = useAuth();
  const [formData, setFormData] = useState({
    role: user.role,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      await usersAPI.update(user._id, formData);
      onSuccess();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update user');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal isOpen={true} onClose={onClose} title="Edit User Role" size="md">
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="bg-danger-50 border border-danger-200 text-danger-700 px-4 py-3 rounded">
            {error}
          </div>
        )}

        <div className="bg-surface-muted/70 p-4 rounded-lg">
          <p className="text-sm text-charcoal-500">User: {user.name || 'Unnamed user'}</p>
          <p className="text-sm text-charcoal-500">Email: {user.email}</p>
        </div>

        <Select
          label="Role"
          value={formData.role}
          onChange={(e) => setFormData({ ...formData, role: e.target.value })}
          options={[
            { value: 'viewer', label: 'Viewer' },
            { value: 'user', label: 'User' },
            { value: 'technician', label: 'Technician' },
            { value: 'manager', label: 'Manager' },
            { value: 'admin', label: 'Admin' },
            { 
              value: 'super_admin', 
              label: 'Super Admin', 
              disabled: !isSuperAdmin 
            },
          ]}
        />
        
        {!isSuperAdmin && (
          <div className="text-xs text-charcoal-500 -mt-2">
            Only super admins can assign the Super Admin role
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-4">
          <Button
            type="button"
            variant="danger"
            leftIcon={<Trash2 className="h-4 w-4" />}
            onClick={onDelete}
            disabled={loading}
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
