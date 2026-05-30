// src/pages/DashboardPage.jsx

import React, { useState, useEffect, useCallback, useMemo, useRef, Suspense, lazy } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '@/services/api';

// Lazy load heavy components
const MyAssetsTable = lazy(() => import('@/components/MyAssetsTable'));

import {
  BarChart3,
  Users,
  ClipboardCheck,
  Package,
  CheckCircle,
  AlertTriangle,
  Monitor,
  Smartphone,
  Tablet,
  LayoutGrid,
} from 'lucide-react';
import Spinner from '@/components/ui/Spinner';

import '../styles/DashBoardPage.css';


// --- FULLY ENHANCED MODAL COMPONENT ---
const ComponentDetailModal = ({ isOpen, onClose, title, data }) => {
    const [activeFilters, setActiveFilters] = useState({});

    // *** CORRECTION APPLIED HERE: Smarter configuration with robust data parsing and complete columns ***
    const componentConfigurations = {
        Monitor: {
            columns: ['Brand', 'Model', 'Serial Number', 'Screen Size'],
            filters: [
                { key: 'brand', label: 'Brand' },
                { key: 'screenSize', label: 'Screen Size' }
            ],
            getValue: (item, key) => {
                switch(key) {
                    case 'brand': return item.brand;
                    case 'model': return item.model;
                    case 'serialNumber': return item.serialNumber;
                    case 'screenSize': {
                        // FIX: First, check specifications as a fallback.
                        if (item.specifications?.screenSize) {
                            return item.specifications.screenSize;
                        }
                        // Then, intelligently parse from the model string, which is the primary source.
                        const match = item.model?.match(/(\d{2,3})\s?(inch|")/i);
                        // Return a standardized format like "27"" if a match is found.
                        return match ? `${match[1]}"` : null;
                    }
                    default: return 'N/A';
                }
            }
        },
        CPU: {
            columns: ['Brand', 'Model', 'Serial Number', 'Processor', 'RAM', 'Storage'],
            filters: [
                { key: 'brand', label: 'Brand' },
                { key: 'processor', label: 'Processor' },
                { key: 'ram', label: 'RAM' }
            ],
            getValue: (item, key) => {
                switch(key) {
                    case 'brand': return item.brand;
                    case 'model': return item.model;
                    case 'serialNumber': return item.serialNumber; // FIX: Added missing serial number access
                    case 'processor': return item.specifications?.processor;
                    case 'ram': return item.specifications?.ram;
                    case 'storage': return item.specifications?.storage;
                    default: return 'N/A';
                }
            }
        },
        Laptop: {
            columns: ['Brand', 'Model', 'Serial Number', 'Processor', 'RAM', 'Storage'],
            filters: [
                { key: 'brand', label: 'Brand' },
                { key: 'ram', label: 'RAM' }
            ],
            getValue: (item, key) => {
                switch(key) {
                    case 'brand': return item.brand;
                    case 'model': return item.model;
                    case 'serialNumber': return item.serialNumber; // FIX: Added missing serial number access
                    case 'processor': return item.specifications?.processor;
                    case 'ram': return item.specifications?.ram;
                    case 'storage': return item.specifications?.storage;
                    default: return 'N/A';
                }
            }
        },
        default: {
            columns: ['Brand', 'Model', 'Serial Number'],
            filters: [{ key: 'brand', label: 'Brand' }],
             getValue: (item, key) => {
                switch(key) {
                    case 'brand': return item.brand;
                    case 'model': return item.model;
                    case 'serialNumber': return item.serialNumber;
                    default: return 'N/A';
                }
            }
        }
    };

    const componentKey = Object.keys(componentConfigurations).find(key => title.toLowerCase().includes(key.toLowerCase())) || 'default';
    const config = componentConfigurations[componentKey];
    
    useEffect(() => {
        if (isOpen) {
            setActiveFilters({});
        }
        const handleEsc = (event) => { if (event.keyCode === 27) onClose(); };
        window.addEventListener('keydown', handleEsc);
        return () => window.removeEventListener('keydown', handleEsc);
    }, [isOpen, onClose]);

    const handleFilterChange = (key, value) => {
        setActiveFilters(prev => ({ ...prev, [key]: value }));
    };
    
    const filterOptions = useMemo(() => {
        if (!data || !config.filters) return {};
        const options = {};
        config.filters.forEach(filter => {
            const values = [...new Set(data.map(item => config.getValue(item, filter.key)))];
            options[filter.key] = values.filter(Boolean).sort();
        });
        return options;
    }, [data, config]);
    
    const filteredData = useMemo(() => {
        if (!Object.keys(activeFilters).length) return data;
        return data.filter(item => {
            return Object.entries(activeFilters).every(([key, value]) => {
                if (!value) return true;
                return config.getValue(item, key) === value;
            });
        });
    }, [data, activeFilters, config]);

    if (!isOpen) return null;

    return (
        <div className="modal-backdrop" onClick={onClose}>
            <div className="modal-container" onClick={e => e.stopPropagation()}>
                <div className="modal-header">
                    <div className="modal-title-section">
                        <h3 className="modal-title">{title}</h3>
                        {data.length !== filteredData.length && (
                             <span className="modal-filtered-count">
                                Showing {filteredData.length} of {data.length} items
                            </span>
                        )}
                    </div>
                    <div className="modal-filters">
                        {config.filters.map(filter => (
                            <div key={filter.key} className="filter-group">
                                <label htmlFor={filter.key}>{filter.label}</label>
                                <select id={filter.key} value={activeFilters[filter.key] || ''} onChange={(e) => handleFilterChange(filter.key, e.target.value)}>
                                    <option value="">All</option>
                                    {filterOptions[filter.key]?.map(option => (<option key={option} value={option}>{option}</option>))}
                                </select>
                            </div>
                        ))}
                    </div>
                    <button className="modal-close-btn" onClick={onClose}>×</button>
                </div>
                <div className="modal-body">
                    <div className="detail-table-wrapper">
                        <table className="detail-table">
                            <thead>
                                <tr>
                                    <th>#</th>
                                    {config.columns.map(col => <th key={col}>{col}</th>)}
                                </tr>
                            </thead>
                            <tbody>
                                {filteredData.length > 0 ? filteredData.map((item, index) => (
                                    <tr key={item._id}>
                                        <td>{index + 1}</td>
                                        {config.columns.map(col => (
                                            <td key={col}>{config.getValue(item, col.toLowerCase().replace(/\s+/g, '')) || 'N/A'}</td>
                                        ))}
                                    </tr>
                                )) : (
                                    <tr>
                                        <td colSpan={config.columns.length + 1} style={{ textAlign: 'center', padding: 'var(--spacing-8)' }}>No matching items found.</td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </div>
    );
};

const useCountUp = (target, duration = 1000) => {
    const [count, setCount] = useState(0);
    const frameRef = useRef();
    
    useEffect(() => {
        const numericTarget = Number(target) || 0;
        const startValue = count; 
        const increment = numericTarget - startValue;

        if (increment === 0) return;

        let startTime = null;

        const animate = (timestamp) => {
            if (!startTime) startTime = timestamp;
            const progress = timestamp - startTime;
            const percentage = Math.min(progress / duration, 1);
            
            const animatedValue = Math.round(startValue + (increment * percentage));
            setCount(animatedValue);

            if (progress < duration) {
                frameRef.current = requestAnimationFrame(animate);
            }
        };

        frameRef.current = requestAnimationFrame(animate);

        return () => cancelAnimationFrame(frameRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [target, duration]);

    return count;
};

const DashboardStatsCard = ({ title, count, icon, className, path, subtitle }) => {
    const navigate = useNavigate();
    const animatedValue = useCountUp(count || 0);
    const handleCardClick = () => { if (path) navigate(path); };

    return (
        <div className={`dashboard-stats-card ${className || ''}`} onClick={handleCardClick} style={{ cursor: path ? 'pointer' : 'default' }}>
            <div className="dashboard-stats-card-icon">{icon}</div>
            <div className="dashboard-stats-card-content">
                <div className="dashboard-stats-card-title">{title}</div>
                <div className="dashboard-stats-card-count">{animatedValue}</div>
                {subtitle && <div className="dashboard-stats-card-subtitle">{subtitle}</div>}
            </div>
        </div>
    );
};

const AdminDashboard = () => {
    const [stats, setStats] = useState(null);
    const [inventory, setInventory] = useState([]);
    const [loading, setLoading] = useState(true);
    const [lastUpdate, setLastUpdate] = useState(new Date());
    const [error, setError] = useState(null);
    const navigate = useNavigate();
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [modalData, setModalData] = useState([]);
    const [modalTitle, setModalTitle] = useState('');

    const fetchDashboardData = useCallback(async () => {
        setLoading(true);
        try {
            setError(null);
            const [statsResponse, inventoryResponse] = await Promise.all([
                api.get('/dashboard/stats'),
                api.get(`/inventory?_t=${new Date().getTime()}`)
            ]);

            const inventoryData = inventoryResponse.data;
            const componentCounts = inventoryData.reduce((acc, item) => {
                const type = item.componentType || 'Other';
                acc[type] = (acc[type] || 0) + 1;
                return acc;
            }, {});
            
            setInventory(inventoryData);

            setStats({
                ...statsResponse.data,
                totalAssets: inventoryData.length,
                componentCounts,
            });
            setLastUpdate(new Date());

        } catch (err) {
            console.error("Failed to fetch initial dashboard data:", err);
            setError('Failed to load dashboard data');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchDashboardData();
    }, [fetchDashboardData]);

    useEffect(() => {
        const updateLiveStats = async () => {
            try {
                const [liveUpdatesResponse, inventoryResponse] = await Promise.all([
                    api.get('/dashboard/live-updates'),
                    api.get(`/inventory?_t=${new Date().getTime()}`)
                ]);
                
                const liveData = liveUpdatesResponse.data;
                const inventoryData = inventoryResponse.data;
                
                setInventory(inventoryData);

                const componentCounts = inventoryData.reduce((acc, item) => {
                  const type = item.componentType || 'Other';
                  acc[type] = (acc[type] || 0) + 1;
                  return acc;
                }, {});

                setStats(prev => ({
                    ...prev,
                    ...liveData,
                    totalAssets: inventoryData.length,
                    componentCounts: componentCounts,
                }));
                setLastUpdate(new Date());

            } catch (err) { console.error("Live update failed:", err); }
        };

        const interval = setInterval(updateLiveStats, 10000);
        return () => clearInterval(interval);
    }, []);

    const handleComponentClick = (componentType) => {
      const filteredData = inventory.filter(item => item.componentType === componentType);
      setModalData(filteredData);
      setModalTitle(`${componentType}`);
      setIsModalOpen(true);
    };

    if (loading) return <div className="dashboard-page-scope"><div className="dashboard-loading"><div className="dashboard-loading-spinner"></div><div className="dashboard-loading-text">Loading live dashboard data...</div></div></div>;
    if (error) return <div className="dashboard-page-scope"><div className="dashboard-error"><div className="dashboard-error-icon">⚠️</div><div className="dashboard-error-title">{error}</div><div className="dashboard-error-description">Please try refreshing the page.</div><button className="dashboard-quick-action-btn" onClick={fetchDashboardData}>Retry</button></div></div>;
    if (!stats) return <div className="dashboard-page-scope"><div className="dashboard-error"><div className="dashboard-error-icon">⚠️</div><div className="dashboard-error-title">Could not load dashboard data</div></div></div>;

    const { totalUsers = 0, assetCategories = {}, openTickets = 0, totalAllocations = 0, totalAssets = 0, closedTickets = 0, pendingTickets = 0, totalTickets = 0, systemHealth = { uptime: 0 }, componentCounts = {} } = stats;

    return (
        <div className="dashboard-page-scope">
            <div className="dashboard-content-wrapper">
                <div className="dashboard-header">
                    <div className="dashboard-header-content">
                        <div className="dashboard-title-section">
                            <h1 className="dashboard-main-title">Dashboard Overview</h1>
                            <p className="dashboard-subtitle">Live IT Management Dashboard</p>
                            <div className="dashboard-last-update">Last updated: {lastUpdate.toLocaleTimeString()}</div>
                        </div>
                        <div className="dashboard-stats">
                            <div className="dashboard-stat-item"><div className="dashboard-stat-number">{totalUsers}</div><div className="dashboard-stat-label">Total Users</div></div>
                            <div className="dashboard-stat-item"><div className="dashboard-stat-number">{openTickets}</div><div className="dashboard-stat-label">Open Tickets</div></div>
                            <div className="dashboard-stat-item"><div className="dashboard-stat-number">{totalAllocations}</div><div className="dashboard-stat-label">Allocations</div></div>
                            <div className="dashboard-stat-item"><div className="dashboard-stat-number">{totalAssets}</div><div className="dashboard-stat-label">Total Assets</div></div>
                        </div>
                    </div>
                </div>
                <div className="dashboard-kpi-section">
                    <div className="dashboard-stats-grid"><div className="dashboard-stats-horizontal">
                        <DashboardStatsCard title="Total Users" count={totalUsers} icon={<Users className="h-6 w-6" aria-hidden />} className="total-users" path="/users" subtitle="Active users in system" />
                        <DashboardStatsCard title="Open Tickets" count={openTickets} icon={<BarChart3 className="h-6 w-6" aria-hidden />} className="open-tickets" path="/tickets?status=Open" subtitle="Tickets requiring attention" />
                        <DashboardStatsCard title="Total Allocations" count={totalAllocations} icon={<ClipboardCheck className="h-6 w-6" aria-hidden />} className="total-allocations" path="/allocations" subtitle="Asset assignments" />
                    </div></div>
                    <div className="dashboard-stats-grid"><div className="dashboard-stats-horizontal">
                        <DashboardStatsCard title="Total Assets" count={totalAssets} icon={<Package className="h-6 w-6" aria-hidden />} className="total-assets" path="/inventory" subtitle="All inventory items" />
                        <DashboardStatsCard title="Closed Tickets" count={closedTickets} icon={<CheckCircle className="h-6 w-6" aria-hidden />} className="closed-tickets" path="/tickets?status=Closed" subtitle="Resolved issues" />
                        <DashboardStatsCard title="Pending Tickets" count={pendingTickets} icon={<AlertTriangle className="h-6 w-6" aria-hidden />} className="pending-tickets" path="/tickets?status=In Progress" subtitle="Awaiting review" />
                    </div></div>
                    {Object.keys(assetCategories).length > 0 && (<div className="dashboard-stats-grid"><div className="dashboard-stats-horizontal">
                        {Object.entries(assetCategories).map(([category, count]) => (<DashboardStatsCard key={category} title={`${category} Assets`} count={count} icon={category.toLowerCase().includes('computer') ? <Monitor className="h-6 w-6" aria-hidden /> : category.toLowerCase().includes('phone') ? <Smartphone className="h-6 w-6" aria-hidden /> : category.toLowerCase().includes('tablet') ? <Tablet className="h-6 w-6" aria-hidden /> : <Package className="h-6 w-6" aria-hidden />} className={`asset-category-${category.toLowerCase().replace(/\s+/g, '-')}`} subtitle={`${category} category`} />))}
                    </div></div>)}
                </div>
                <div className="dashboard-content-section">
                    <div className="dashboard-info-card-wrapper">
                        <div className="dashboard-info-card-header"><h3 className="dashboard-info-card-title">📊 System Overview</h3></div>
                        <div className="dashboard-info-card-content">
                            <div className="system-metrics">
                                <div className="metric-item"><span className="metric-label">Total Tickets:</span><span className="metric-value">{totalTickets}</span></div>
                                <div className="metric-item"><span className="metric-label">Resolution Rate:</span><span className="metric-value">{totalTickets ? Math.round((closedTickets / totalTickets) * 100) : 0}%</span></div>
                                <div className="metric-item"><span className="metric-label">System Uptime:</span><span className="metric-value">{Math.round(systemHealth.uptime / 3600)}h</span></div>
                            </div>
                            <div className="dashboard-quick-actions">
                                <button className="dashboard-quick-action-btn" onClick={() => navigate('/tickets')}>View Tickets</button>
                                <button className="dashboard-quick-action-btn secondary" onClick={() => navigate('/inventory')}>Manage Inventory</button>
                                <button
                                    className="dashboard-quick-action-btn"
                                    style={{ background: '#2563eb', color: 'white' }}
                                    onClick={() => navigate('/admin/manage-data')}
                                >
                                    Manage Data
                                </button>
                                <button className="dashboard-quick-action-btn success" onClick={() => navigate('/users')}>User Management</button>
                            </div>
                        </div>
                    </div>
                    <div className="dashboard-asset-table-wrapper">
                        <div className="dashboard-asset-table-header"><h3 className="dashboard-asset-table-title flex items-center gap-2"><LayoutGrid className="h-5 w-5" aria-hidden />Component Breakdown</h3></div>
                        <div className="dashboard-asset-table-content">
                            {Object.keys(componentCounts).length > 0 ? (<div className="component-breakdown-list">
                                {Object.entries(componentCounts).sort((a, b) => b[1] - a[1]).map(([component, count]) => (
                                    <div key={component} className="component-item" onClick={() => handleComponentClick(component)}>
                                        <span className="component-name">{component}</span>
                                        <span className="component-count">{count}</span>
                                    </div>
                                ))}
                            </div>) : (<p>No component data available.</p>)}
                        </div>
                    </div>
                </div>
            </div>
            <ComponentDetailModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title={modalTitle} data={modalData} />
        </div>
    );
};


const EmployeeDashboard = () => {
    const [userStats, setUserStats] = useState(null);
    const [loading, setLoading] = useState(true);
    const [lastUpdate, setLastUpdate] = useState(null);
    const [error, setError] = useState(null);
    const user = JSON.parse(sessionStorage.getItem('user'));
    const navigate = useNavigate();

    const fetchUserDashboardData = useCallback(async () => {
        try {
            setError(null);
            const response = await api.get('/dashboard/my-dashboard');
            setUserStats(response.data);
            setLastUpdate(new Date());
        } catch (error) {
            console.error("Failed to fetch user dashboard data:", error);
            setError('Failed to load your dashboard data');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchUserDashboardData();
        const interval = setInterval(fetchUserDashboardData, 30000);
        return () => clearInterval(interval);
    }, [fetchUserDashboardData]);

    if (!user) {
        return <div className="dashboard-page-scope"><div className="dashboard-loading"><div className="dashboard-loading-spinner"></div><div className="dashboard-loading-text">Loading user data...</div></div></div>;
    }
    if (loading) {
        return <div className="dashboard-page-scope"><div className="dashboard-loading"><div className="dashboard-loading-spinner"></div><div className="dashboard-loading-text">Loading your dashboard...</div></div></div>;
    }
    if (error) {
        return <div className="dashboard-page-scope"><div className="dashboard-error"><div className="dashboard-error-icon">⚠️</div><div className="dashboard-error-title">{error}</div><div className="dashboard-error-description">Please try refreshing the page.</div><button className="dashboard-quick-action-btn" onClick={fetchUserDashboardData}>Retry</button></div></div>;
    }

    // --- THIS IS THE FIX ---
    // The user object properties being accessed did not match the actual schema
    // (e.g., component was trying to access `user.department` instead of `user.domain`).
    // This correction maps the display labels to the correct properties from the `user` object.
    const employeeDetails = {
        "Full Name": user.name,
        "Email Address": user.email,
        "Position": user.role,
        "Department": user.domain,
        "Employee Code": user.employeeId,
    };

    return (
        <div className="dashboard-page-scope">
            <div className="dashboard-content-wrapper">
                <div className="dashboard-header">
                    <div className="dashboard-header-content">
                        <div className="dashboard-title-section">
                            <h1 className="dashboard-main-title">Welcome, {user.name}</h1>
                            <p className="dashboard-subtitle">Your personal IT dashboard</p>
                            {lastUpdate && <div className="dashboard-last-update">Last updated: {lastUpdate.toLocaleTimeString()}</div>}
                        </div>
                        <div className="dashboard-stats">
                            <div className="dashboard-stat-item"><div className="dashboard-stat-number">{userStats?.myAssets || 0}</div><div className="dashboard-stat-label">My Assets</div></div>
                            <div className="dashboard-stat-item"><div className="dashboard-stat-number">{userStats?.myOpenTickets || 0}</div><div className="dashboard-stat-label">Active Tickets</div></div>
                            <div className="dashboard-stat-item"><div className="dashboard-stat-number">{userStats?.myCompletedTickets || 0}</div><div className="dashboard-stat-label">Completed Tasks</div></div>
                        </div>
                    </div>
                </div>
                <div className="dashboard-kpi-section">
                    <div className="dashboard-stats-grid"><div className="dashboard-stats-horizontal">
                        <DashboardStatsCard title="My Assets" count={userStats?.myAssets} icon={<Package className="h-6 w-6" aria-hidden />} className="my-assets" path="/my-assets" subtitle="Assigned to you" />
                        <DashboardStatsCard title="Active Tickets" count={userStats?.myOpenTickets} icon={<BarChart3 className="h-6 w-6" aria-hidden />} className="my-tickets" path="/tickets?status=Open" subtitle="Requiring attention" />
                        <DashboardStatsCard title="Completed Tasks" count={userStats?.myCompletedTickets} icon={<CheckCircle className="h-6 w-6" aria-hidden />} className="completed-tasks" path="/tickets?status=Closed" subtitle="Successfully resolved" />
                    </div></div>
                </div>
                <div className="dashboard-content-section">
                    <div className="dashboard-info-card-wrapper">
                        <div className="dashboard-info-card-header"><h3 className="dashboard-info-card-title">👤 My Profile Details</h3></div>
                        <div className="dashboard-info-card-content"><div className="profile-details">
                            {Object.entries(employeeDetails).map(([key, value]) => (
                                <div key={key} className="profile-detail-item"><span className="profile-detail-label">{key}:</span><span className="profile-detail-value">{value || 'N/A'}</span></div>
                            ))}
                        </div></div>
                    </div>
                    <div className="dashboard-asset-table-wrapper">
                        <div className="dashboard-asset-table-header"><h3 className="dashboard-asset-table-title">💼 My Assigned Assets</h3></div>
                        <div className="dashboard-asset-table-content">
                            <Suspense fallback={
                                <div className="flex min-h-[200px] items-center justify-center">
                                    <Spinner className="h-8 w-8" />
                                </div>
                            }>
                                <MyAssetsTable />
                            </Suspense>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

const DashboardPage = () => {
    const user = JSON.parse(sessionStorage.getItem('user'));
    if (!user) {
        return (
            <div className="flex min-h-0 flex-1 items-center justify-center p-4">
                <div className="dashboard-loading">
                    <div className="dashboard-loading-spinner" />
                    <div className="dashboard-loading-text">Loading user session...</div>
                </div>
            </div>
        );
    }
    const isAdminOrTech = user?.role === 'admin' || user?.role === 'technician';
    /* No PageLayout/Paper — a white sheet under the fixed topbar read as an empty strip above the navy header */
    return isAdminOrTech ? <AdminDashboard /> : <EmployeeDashboard />;
};

export default DashboardPage;