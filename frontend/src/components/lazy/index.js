// Lazy-loaded components for better code splitting
import { lazy } from 'react';

// Heavy components that can be lazy-loaded
export const MyAssetsTable = lazy(() => import('../MyAssetsTable'));
export const AssetForm = lazy(() => import('../AssetForm'));
export const TicketForm = lazy(() => import('../TicketForm'));
export const WarrantyStatus = lazy(() => import('../WarrantyStatus'));
export const MyAssetGrid = lazy(() => import('../MyAssetGrid'));
export const InfoCard = lazy(() => import('../InfoCard'));

// Heavy page components (already handled in App.jsx, but keeping for reference)
export const DashboardPage = lazy(() => import('../../pages/DashboardPage'));
export const InventoryPage = lazy(() => import('../../pages/InventoryPage'));
export const AllocationPage = lazy(() => import('../../pages/AllocationPage'));
export const TicketListPage = lazy(() => import('../../pages/TicketListPage'));
export const UserListPage = lazy(() => import('../../pages/UserListPage'));
export const ManageComponentTypes = lazy(() => import('../../pages/ManageComponentTypes'));
export const RoboticsInventoryPage = lazy(() => import('../../pages/RoboticsInventoryPage'));
export const InquiryListPage = lazy(() => import('../../pages/InquiryListPage'));
export const MyAnalyticsPage = lazy(() => import('../../pages/MyAnalyticsPage'));
export const HRInventoryPage = lazy(() => import('../../pages/HRInventoryPage'));
