import { useNavigate, useLocation } from 'react-router-dom';
import {
  Menu,
  X,
  User,
  LogOut,
  LayoutDashboard,
  PcCase,
  Package,
  Users,
  GitBranch,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  CalendarDays,
  FileSpreadsheet,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';

const SIDEBAR_STORAGE_KEY = 'byline-sidebar-collapsed';

const Layout = ({ children }) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout, isAdmin, isManager, isStaff, isSuperAdmin } = useAuth();

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_STORAGE_KEY, String(collapsed));
    } catch {
      // ignore storage errors
    }
  }, [collapsed]);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth >= 1024) setMobileOpen(false);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const navItems = [
    { path: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { path: '/workstations', label: isStaff ? 'Workstation Kits' : 'My Workstation Kit', icon: PcCase },
    { path: '/inventory', label: 'IT Inventory', icon: Package },
    { path: '/allocations', label: isStaff ? 'Allocations' : 'My Allocations', icon: GitBranch },
  ];

  if (isStaff || isSuperAdmin) {
    navItems.push({ path: '/accounts-sheet', label: 'Accounts Sheet', icon: FileSpreadsheet });
  }

  if (isManager) {
    navItems.push({ path: '/users', label: 'Users', icon: Users });
  }

  if (isAdmin || isSuperAdmin) {
    navItems.push({ path: '/settings', label: 'Settings', icon: Settings });
  }

  const isActive = (path) =>
    location.pathname === path ||
    (path !== '/admin' && location.pathname.startsWith(`${path}/`));

  const sidebarWidth = collapsed ? 'lg:w-[4.5rem]' : 'lg:w-64';
  const mainOffset = collapsed ? 'lg:ml-[4.5rem]' : 'lg:ml-64';

  const NavLink = ({ item, compact = false }) => {
    const Icon = item.icon;
    const active = isActive(item.path);
    return (
      <button
        type="button"
        title={compact ? item.label : undefined}
        aria-current={active ? 'page' : undefined}
        onClick={(event) => {
          event.stopPropagation();
          setMobileOpen(false);
          navigate(item.path);
        }}
        className={`group flex w-full items-center gap-3 rounded-lg text-left transition-colors ${
          compact ? 'justify-center px-2 py-2.5' : 'px-3 py-2.5'
        } ${
          active
            ? 'bg-primary-700 text-surface-raised'
            : 'text-charcoal-300 hover:bg-charcoal-700 hover:text-surface-raised'
        }`}
      >
        <Icon className="w-5 h-5 shrink-0" />
        {!compact && (
          <span className="text-sm font-medium truncate">{item.label}</span>
        )}
      </button>
    );
  };

  const SidebarBody = ({ compact = false, showClose = false }) => (
    <div className="flex h-full flex-col">
      <div
        className={`flex h-14 shrink-0 items-center border-b border-charcoal-700 ${
          compact ? 'justify-center px-2' : 'justify-between px-4'
        }`}
      >
        {!compact && (
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold tracking-wide text-surface-raised">
              Byline IT
            </p>
            <p className="truncate text-xs text-charcoal-400">Management</p>
          </div>
        )}
        {compact && (
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-charcoal-700 text-xs font-semibold text-surface-raised">
            BI
          </span>
        )}
        {showClose && (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-charcoal-400 hover:bg-charcoal-700 hover:text-surface-raised"
            aria-label="Close menu"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      <nav className={`flex-1 space-y-1 overflow-y-auto py-3 ${compact ? 'px-2' : 'px-3'}`}>
        {navItems.map((item) => (
          <NavLink key={item.path} item={item} compact={compact} />
        ))}
      </nav>

      <div className={`border-t border-charcoal-700 ${compact ? 'p-2' : 'p-3'}`}>
        {!compact && (
          <div className="mb-2 flex items-center gap-3 rounded-lg px-2 py-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-charcoal-700">
              <User className="w-4 h-4 text-charcoal-300" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-surface-raised">
                {user?.fullName}
              </p>
              <p className="truncate text-xs text-charcoal-400">{user?.email}</p>
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={handleLogout}
          title={compact ? 'Logout' : undefined}
          className={`flex w-full items-center gap-2 rounded-lg text-sm text-charcoal-300 transition-colors hover:bg-charcoal-700 hover:text-surface-raised ${
            compact ? 'justify-center px-2 py-2.5' : 'px-3 py-2'
          }`}
        >
          <LogOut className="w-4 h-4 shrink-0" />
          {!compact && <span>Logout</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen min-h-dvh bg-surface">
      {mobileOpen && (
        <div
          className="fixed inset-0 z-[1090] bg-charcoal-900/40 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Mobile drawer */}
      <aside
        className={`pointer-events-auto fixed inset-y-0 left-0 z-[1100] w-[min(18rem,85vw)] bg-charcoal-800 text-surface-raised shadow-lg transition-transform duration-300 lg:hidden ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <SidebarBody showClose />
      </aside>

      {/* Desktop sidebar */}
      <aside
        className={`pointer-events-auto fixed inset-y-0 left-0 z-[1100] hidden isolate bg-charcoal-800 text-surface-raised transition-all duration-300 lg:block ${sidebarWidth}`}
      >
        <SidebarBody compact={collapsed} />
      </aside>

      <div className={`min-h-screen min-h-dvh transition-all duration-300 ${mainOffset}`}>
        <header className="sticky top-0 z-30 border-b border-surface-border bg-surface-raised/90 backdrop-blur-sm">
          <div className="flex h-14 items-center justify-between gap-3 px-3 sm:px-4 lg:px-6">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="rounded-lg p-2 text-charcoal-600 hover:bg-surface-muted lg:hidden"
                aria-label="Open menu"
              >
                <Menu className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => setCollapsed((v) => !v)}
                className="hidden rounded-lg p-2 text-charcoal-600 hover:bg-surface-muted lg:inline-flex"
                aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              >
                {collapsed ? (
                  <PanelLeftOpen className="w-5 h-5" />
                ) : (
                  <PanelLeftClose className="w-5 h-5" />
                )}
              </button>

              <div className="min-w-0 lg:hidden">
                <p className="truncate text-sm font-semibold text-charcoal-800">
                  Byline IT
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              <div className="hidden items-center gap-2 rounded-lg px-2 py-1.5 text-charcoal-600 sm:flex">
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-surface-muted">
                  <User className="w-4 h-4" />
                </div>
                <span className="max-w-[10rem] truncate text-sm font-medium text-charcoal-700">
                  {user?.fullName}
                </span>
              </div>
            </div>
          </div>
        </header>

        <main className="w-full px-3 py-3 sm:px-4 sm:py-4 lg:px-5 lg:py-5 xl:px-6">
          {children}
        </main>
      </div>
    </div>
  );
};

export function PageHeader({ title, subtitle, center, actions, stackActions = false }) {
  return (
    <header className="shrink-0 rounded-xl border border-surface-border bg-white px-3 py-2 shadow-card sm:px-4">
      <div
        className={
          stackActions
            ? 'flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3'
            : 'flex items-center gap-3'
        }
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-end gap-2">
            <h1 className="truncate text-base font-semibold tracking-tight text-charcoal-900 sm:text-lg">
              {title}
            </h1>
            <span
              className="mb-1 hidden h-[3px] w-7 shrink-0 rounded-full bg-info-500 sm:block"
              aria-hidden="true"
            />
          </div>
          {subtitle && <p className="truncate text-xs text-charcoal-500">{subtitle}</p>}
        </div>

        {center && (
          <div className="hidden min-w-0 md:flex md:justify-center">{center}</div>
        )}

        {actions && (
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
            {actions}
          </div>
        )}
      </div>
    </header>
  );
}

function SnapshotDate() {
  const snapshotDate = new Date().toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  return (
    <div className="inline-flex max-w-full items-center gap-2 rounded-full border border-surface-border bg-surface px-2.5 py-1 text-xs text-charcoal-700 sm:text-sm">
      <CalendarDays className="h-3.5 w-3.5 shrink-0 text-info-600" />
      <span className="whitespace-nowrap font-medium">{snapshotDate}</span>
    </div>
  );
}

export const PageLayout = ({ title, subtitle, action, children }) => {
  return (
    <div className="w-full">
      <div className="mb-2">
        <PageHeader
          title={title}
          subtitle={subtitle}
          center={<SnapshotDate />}
          actions={action}
          stackActions
        />
      </div>
      {children}
    </div>
  );
};

export default Layout;
