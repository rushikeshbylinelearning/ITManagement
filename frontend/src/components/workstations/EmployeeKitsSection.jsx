import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Card,
  CardContent,
  Badge,
  Button,
  Input,
  Spinner,
  EmptyState,
  Pagination,
} from '@/components/ui';
import { Eye, KeyRound, Monitor, PcCase, Search, Shield, Users } from 'lucide-react';
import { employeeKitsAPI } from '@/services/api';

const PAGE_SIZE = 20;

const apiError = (error, fallback) =>
  error.response?.data?.msg ||
  error.response?.data?.error ||
  error.response?.data?.message ||
  fallback;

export function EmployeeKitsSection() {
  const navigate = useNavigate();
  const [employees, setEmployees] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const response = await employeeKitsAPI.getAll({
        page,
        limit: PAGE_SIZE,
        search: search.trim() || undefined,
      });
      setEmployees(response.data.employees || []);
      setTotal(response.data.pagination?.total || 0);
      setTotalPages(response.data.pagination?.pages || 1);
    } catch (err) {
      setError(apiError(err, 'Failed to load employee workstation kits'));
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => {
    const handle = setTimeout(() => {
      load();
    }, 200);
    return () => clearTimeout(handle);
  }, [load]);

  return (
    <div className="space-y-4">
      <Card padding={false}>
        <CardContent className="p-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal-400" />
              <Input
                placeholder="Search employee by name, email, code, or department..."
                value={search}
                className="!pl-9"
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
              />
            </div>
            <p className="text-xs text-charcoal-500">
              {total} employee{total === 1 ? '' : 's'} · Pulled live from Asset Allocations, Kits &amp; Logins
            </p>
          </div>
        </CardContent>
      </Card>

      {error ? (
        <EmptyState
          icon={Shield}
          title="Could not load employee kits"
          description={error}
          actionLabel="Try again"
          onAction={load}
        />
      ) : loading ? (
        <div className="flex justify-center py-12">
          <Spinner size="lg" />
        </div>
      ) : employees.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No employee kits found"
          description={
            search
              ? 'No employees match your search.'
              : 'Allocate hardware on the Allocations page or import logins to populate employee kits.'
          }
        />
      ) : (
        <>
          <Card padding={false}>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-surface-border text-sm">
                <thead className="bg-surface-muted text-left text-xs uppercase tracking-wide text-charcoal-500">
                  <tr>
                    <th className="px-4 py-3">Employee</th>
                    <th className="px-4 py-3">IT Hardware &amp; Allocations</th>
                    <th className="px-4 py-3">Workstation Kits</th>
                    <th className="px-4 py-3">Software &amp; Logins</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-border">
                  {employees.map(({ user, summary, preview }) => (
                    <tr
                      key={user._id}
                      className="cursor-pointer hover:bg-surface-muted/60 transition-colors"
                      onClick={() => navigate(`/workstations/employee/${user._id}`)}
                    >
                      <td className="px-4 py-3">
                        <p className="font-medium text-charcoal-900">{user.name}</p>
                        <p className="text-xs text-charcoal-500">
                          {[user.referenceCode || user.employeeId, user.department, user.email]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <Badge variant={summary.allocations > 0 ? 'info' : 'gray'} size="sm">
                            <Monitor className="mr-1 inline h-3 w-3" />
                            {summary.allocations}
                          </Badge>
                          {preview.hardware.length > 0 && (
                            <span className="truncate max-w-[220px] text-xs text-charcoal-600">
                              {preview.hardware.join(', ')}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <Badge variant={summary.kits > 0 ? 'success' : 'gray'} size="sm">
                            <PcCase className="mr-1 inline h-3 w-3" />
                            {summary.kits}
                          </Badge>
                          {preview.kits.length > 0 && (
                            <span className="truncate max-w-[160px] text-xs text-charcoal-600">
                              {preview.kits.join(', ')}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant={summary.accounts > 0 ? 'primary' : 'gray'} size="sm">
                            <KeyRound className="mr-1 inline h-3 w-3" />
                            {summary.accounts} login{summary.accounts === 1 ? '' : 's'}
                          </Badge>
                          {summary.software > 0 && (
                            <Badge variant="info" size="sm">
                              {summary.software} software
                            </Badge>
                          )}
                          {preview.accounts.length > 0 && (
                            <span className="truncate max-w-[200px] text-xs text-charcoal-600">
                              {preview.accounts.join(', ')}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                        <Button
                          size="sm"
                          variant="outline"
                          leftIcon={<Eye className="h-4 w-4" />}
                          onClick={() => navigate(`/workstations/employee/${user._id}`)}
                        >
                          View kit
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {totalPages > 1 && (
            <div className="flex justify-center">
              <Pagination
                currentPage={page}
                totalPages={totalPages}
                onPageChange={setPage}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default EmployeeKitsSection;
