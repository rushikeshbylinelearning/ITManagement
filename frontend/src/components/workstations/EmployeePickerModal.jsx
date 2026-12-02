import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Modal, Input, Spinner, EmptyState } from '@/components/ui';
import { UserSearch } from 'lucide-react';
import { usersAPI } from '@/services/api';

/**
 * Staff-only: find an employee and open their full workstation kit.
 */
export function EmployeePickerModal({ onClose }) {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const handle = setTimeout(async () => {
      setLoading(true);
      try {
        const response = await usersAPI.getAll({
          search: search || undefined,
          isActive: true,
          limit: 15,
          sortBy: 'name',
          sortOrder: 'asc',
        });
        setUsers(response.data.users || []);
      } catch {
        setUsers([]);
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => clearTimeout(handle);
  }, [search]);

  return (
    <Modal isOpen onClose={onClose} title="Open an employee kit" size="md">
      <div className="space-y-4">
        <Input
          label="Employee"
          value={search}
          placeholder="Name, email or employee code"
          autoFocus
          onChange={(event) => setSearch(event.target.value)}
        />
        {loading ? (
          <div className="flex justify-center py-6">
            <Spinner />
          </div>
        ) : users.length === 0 ? (
          <EmptyState icon={UserSearch} title="No employees found" description="Try a different name or code" />
        ) : (
          <ul className="max-h-80 divide-y divide-surface-border overflow-y-auto rounded-lg border border-surface-border">
            {users.map((user) => (
              <li key={user._id}>
                <button
                  type="button"
                  className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-surface-muted"
                  onClick={() => {
                    onClose();
                    navigate(`/workstations/employee/${user._id}`);
                  }}
                >
                  <span className="font-medium">{user.name}</span>
                  <span className="text-charcoal-500">{user.referenceCode || user.email}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}

export default EmployeePickerModal;
