// Feature-based lazy loading for better code splitting
import { lazy } from 'react';

// Authentication pages (lightweight, can be loaded together)
export const AuthPages = {
  LoginUnified: lazy(() => import('../LoginUnified')),
  RegisterPage: lazy(() => import('../RegisterPage'))
};

// Dashboard and analytics (medium weight)
export const DashboardPages = {
  DashboardPage: lazy(() => import('../DashboardPage')),
  MyAnalyticsPage: lazy(() => import('../MyAnalyticsPage'))
};

// Inventory management (heavy - lots of data tables and forms)
export const InventoryPages = {
  InventoryPage: lazy(() => import('../InventoryPage')),
  RoboticsInventoryPage: lazy(() => import('../RoboticsInventoryPage')),
  HRInventoryPage: lazy(() => import('../HRInventoryPage')),
  SystemsPage: lazy(() => import('../SystemsPage')),
  SystemDetailPage: lazy(() => import('../SystemDetailPage')),
};

// User and ticket management (medium weight)
export const ManagementPages = {
  UserListPage: lazy(() => import('../UserListPage')),
  TicketListPage: lazy(() => import('../TicketListPage')),
  AllocationPage: lazy(() => import('../AllocationPage')),
  InquiryListPage: lazy(() => import('../InquiryListPage'))
};

// Admin features (heavy - complex forms and data management)
export const AdminPages = {
  ManageComponentTypes: lazy(() => import('../ManageComponentTypes'))
};

