import { createBrowserRouter, Navigate } from 'react-router-dom';
import { AppLayout } from '@/app/layout';
import { ProtectedRoute, RequirePermission } from '@/app/protected';
import { LoginPage } from '@/pages/LoginPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { OrdersPage } from '@/pages/OrdersPage';
import { UsersPage } from '@/pages/UsersPage';
import { RolesPage } from '@/pages/RolesPage';
import { InventoryPage } from '@/pages/InventoryPage';
import { SettingsPage } from '@/pages/SettingsPage';
import { AuditPage, ReportsPage, CompaniesPage } from '@/pages/simple-pages';
import { ProductsPage, CategoriesPage, BrandsPage, CustomersPage, CouponsPage, CarriersPage, WarehousesPage, ShippingMethodsPage } from '@/features/resources';

const p = (permission: string, el: React.ReactNode) => <RequirePermission permission={permission}>{el}</RequirePermission>;

export const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  {
    path: '/',
    element: (
      <ProtectedRoute>
        <AppLayout />
      </ProtectedRoute>
    ),
    children: [
      { index: true, element: p('dashboard:read', <DashboardPage />) },
      { path: 'products', element: p('product:read', <ProductsPage />) },
      { path: 'categories', element: p('category:read', <CategoriesPage />) },
      { path: 'brands', element: p('brand:read', <BrandsPage />) },
      { path: 'inventory', element: p('inventory:read', <InventoryPage />) },
      { path: 'warehouses', element: p('warehouse:read', <WarehousesPage />) },
      { path: 'orders', element: p('order:read', <OrdersPage />) },
      { path: 'customers', element: p('customer:read', <CustomersPage />) },
      { path: 'coupons', element: p('coupon:read', <CouponsPage />) },
      { path: 'carriers', element: p('carrier:read', <CarriersPage />) },
      { path: 'shipping-methods', element: p('shipping:read', <ShippingMethodsPage />) },
      { path: 'reports', element: p('report:read', <ReportsPage />) },
      { path: 'users', element: p('user:read', <UsersPage />) },
      { path: 'roles', element: p('role:read', <RolesPage />) },
      { path: 'companies', element: p('company:manage_all', <CompaniesPage />) },
      { path: 'audit', element: p('audit:read', <AuditPage />) },
      { path: 'settings', element: p('settings:read', <SettingsPage />) },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
]);
