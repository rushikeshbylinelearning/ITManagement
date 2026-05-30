import React, { useState, useEffect } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Package,
  Monitor,
  Bot,
  QrCode,
  Laptop,
  Users,
  Ticket,
  HelpCircle,
  UsersRound,
  LogOut,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import '../styles/Layout.css';

const drawerWidth = 220;
const appBarHeight = 52;

const Layout = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [inventoryOpen, setInventoryOpen] = useState(false);
  const user = JSON.parse(sessionStorage.getItem('user') || 'null');
  const userRole = user ? user.role : null;

  const isInventoryActive =
    location.pathname.startsWith('/inventory') ||
    location.pathname.startsWith('/robotics-inventory');

  useEffect(() => {
    setInventoryOpen(isInventoryActive);
  }, [isInventoryActive]);

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', {
        method: 'GET',
        credentials: 'include',
      });
    } catch (err) {
      console.error('Logout error:', err);
    } finally {
      sessionStorage.removeItem('user');
      sessionStorage.removeItem('authTimestamp');
      navigate('/login', { replace: true });
    }
  };

  const allMenuItems = [
    {
      text: 'Dashboard',
      icon: LayoutDashboard,
      path: '/dashboard',
      roles: ['admin', 'technician', 'employee', 'intern'],
    },
    {
      text: 'Inventory',
      icon: Package,
      roles: ['admin', 'technician'],
      subItems: [
        { text: 'IT Inventory', icon: Monitor, path: '/inventory', roles: ['admin', 'technician'] },
        { text: 'Robotics Inventory', icon: Bot, path: '/robotics-inventory', roles: ['admin', 'technician'] },
      ],
    },
    { text: 'IT Systems', icon: QrCode, path: '/systems', roles: ['admin', 'technician'] },
    { text: 'QR Scanner', icon: QrCode, path: '/scanner', roles: ['admin', 'technician'] },
    { text: 'Allocations', icon: Laptop, path: '/allocations', roles: ['admin', 'technician'] },
    { text: 'Users', icon: Users, path: '/users', roles: ['admin'] },
    {
      text: 'Tickets',
      icon: Ticket,
      path: '/tickets',
      roles: ['admin', 'technician', 'employee', 'intern'],
    },
    { text: 'Inquiries', icon: HelpCircle, path: '/inquiries', roles: ['admin'] },
    { text: 'HR', icon: UsersRound, path: '/hr', roles: ['admin', 'technician'] },
  ];

  const visibleMenuItems = allMenuItems.filter(
    (item) => userRole && item.roles.includes(userRole)
  );

  const navBtnClass = (active) =>
    `app-nav-item${active ? ' app-nav-item--active' : ''}`;

  return (
    <div
      className="app-shell"
      style={{ '--app-sidebar-width': `${drawerWidth}px`, '--app-bar-height': `${appBarHeight}px` }}
    >
      <header className="app-topbar">
        <h1 className="app-topbar-title">IT Management Portal</h1>
        <button type="button" className="app-topbar-logout" onClick={handleLogout}>
          <LogOut size={18} aria-hidden />
          Logout
        </button>
      </header>

      <aside className="app-sidebar">
        <nav className="app-sidebar-nav" aria-label="Main navigation">
          {visibleMenuItems.map((item) => {
            const Icon = item.icon;

            if (item.subItems) {
              const isActive = isInventoryActive;
              const isOpen = inventoryOpen;

              return (
                <div key={item.text} className="app-nav-group">
                  <button
                    type="button"
                    className={navBtnClass(isActive && !isOpen)}
                    onClick={() => setInventoryOpen((o) => !o)}
                  >
                    <Icon className="app-nav-icon" size={20} aria-hidden />
                    <span className="app-nav-label">{item.text}</span>
                    {isOpen ? (
                      <ChevronUp className="app-nav-chevron" size={18} aria-hidden />
                    ) : (
                      <ChevronDown className="app-nav-chevron" size={18} aria-hidden />
                    )}
                  </button>
                  {isOpen ? (
                    <div className="app-nav-sub">
                      {item.subItems
                        .filter((sub) => sub.roles.includes(userRole))
                        .map((subItem) => {
                          const SubIcon = subItem.icon;
                          const subActive = location.pathname === subItem.path;
                          return (
                            <button
                              key={subItem.text}
                              type="button"
                              className={`${navBtnClass(subActive)} app-nav-item--sub`}
                              onClick={() => navigate(subItem.path)}
                            >
                              <SubIcon className="app-nav-icon" size={18} aria-hidden />
                              <span className="app-nav-label">{subItem.text}</span>
                            </button>
                          );
                        })}
                    </div>
                  ) : null}
                </div>
              );
            }

            const active = location.pathname.startsWith(item.path);

            return (
              <button
                key={item.text}
                type="button"
                className={navBtnClass(active)}
                onClick={() => navigate(item.path)}
              >
                <Icon className="app-nav-icon" size={20} aria-hidden />
                <span className="app-nav-label">{item.text}</span>
              </button>
            );
          })}
        </nav>
      </aside>

      <main className="app-main-content">
        <div className="app-main-outlet">
          <Outlet />
        </div>
      </main>
    </div>
  );
};

export default Layout;
