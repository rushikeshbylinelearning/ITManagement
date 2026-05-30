import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useHRInventory } from './HRInventoryPage'; // Assuming context is exported from here
// import '@/styles/HRPage.css'; // Shared styles for HR section

const DashboardHeader = React.memo(() => {
    const navigate = useNavigate();
    return (
        <header className="hr-dashboard-header">
            <h1 className="hr-dashboard-title">HR Inventory Dashboard</h1>
            <div className="dashboard-nav-buttons">
                <button className="nav-btn active">Dashboard</button>
                <button className="nav-btn" onClick={() => navigate('/hr/inventory')}>Inventory List</button>
            </div>
        </header>
    );
});

const CategoryGrid = React.memo(({ categories, onCardClick }) => {
    if (categories.length === 0) {
        return (
            <div className="dashboard-card">
                <p className="card-title">No inventory categories found.</p>
                <p className="card-description">Add items in the inventory page to see them here.</p>
            </div>
        );
    }
    return (
        <div className="dashboard-grid">
            {categories.map(([category, count]) => (
                <div key={category} className="dashboard-card clickable" onClick={() => onCardClick(category)}>
                    <p className="card-title">{category}</p>
                    <p className="card-value">{count}</p>
                    <p className="card-description">Total Items</p>
                </div>
            ))}
        </div>
    );
});

const HRDashboardPage = () => {
    const { items, loading, error } = useHRInventory();
    const navigate = useNavigate();

    const categoryList = useMemo(() => {
        const safeItems = Array.isArray(items) ? items : [];
        const categoryCounts = safeItems.reduce((acc, item) => {
            const category = item.type || 'Uncategorized';
            acc[category] = (acc[category] || 0) + (item.quantity || 1);
            return acc;
        }, {});
        return Object.entries(categoryCounts).sort((a, b) => a[0].localeCompare(b[0]));
    }, [items]);

    const handleCardClick = (category) => {
        navigate(`/hr/inventory?category=${encodeURIComponent(category)}`);
    };

    return (
        <div className="hr-dashboard-page">
            <div className="hr-dashboard-content-wrapper">
                <DashboardHeader />
                <div className="dashboard-scroll-container">
                    {loading && <div className="hr-dashboard-feedback-wrapper"><div className="hr-dashboard-spinner"></div></div>}
                    {error && <div className="feedback-message error">{error}</div>}
                    {!loading && !error && (
                        <>
                            <h3 className="dashboard-section-title">Inventory by Category</h3>
                            <CategoryGrid categories={categoryList} onCardClick={handleCardClick} />
                        </>
                    )}
                </div>
            </div>
        </div>
    );
};

export default HRDashboardPage;