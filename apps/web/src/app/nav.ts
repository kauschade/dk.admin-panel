import {
  LayoutDashboard,
  Package,
  Tags,
  Bookmark,
  ShoppingCart,
  Users,
  ShieldCheck,
  UserCircle,
  Ticket,
  Truck,
  Warehouse,
  Boxes,
  Settings,
  ScrollText,
  Building2,
  BarChart3,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
  permission: string;
  group: string;
}

export const NAV: NavItem[] = [
  { label: 'Dashboard', to: '/', icon: LayoutDashboard, permission: 'dashboard:read', group: 'Geral' },

  { label: 'Produtos', to: '/products', icon: Package, permission: 'product:read', group: 'Catálogo' },
  { label: 'Categorias', to: '/categories', icon: Tags, permission: 'category:read', group: 'Catálogo' },
  { label: 'Marcas', to: '/brands', icon: Bookmark, permission: 'brand:read', group: 'Catálogo' },
  { label: 'Estoque', to: '/inventory', icon: Boxes, permission: 'inventory:read', group: 'Catálogo' },
  { label: 'Depósitos', to: '/warehouses', icon: Warehouse, permission: 'warehouse:read', group: 'Catálogo' },

  { label: 'Pedidos', to: '/orders', icon: ShoppingCart, permission: 'order:read', group: 'Vendas' },
  { label: 'Clientes', to: '/customers', icon: UserCircle, permission: 'customer:read', group: 'Vendas' },
  { label: 'Cupons', to: '/coupons', icon: Ticket, permission: 'coupon:read', group: 'Vendas' },
  { label: 'Transportadoras', to: '/carriers', icon: Truck, permission: 'carrier:read', group: 'Vendas' },
  { label: 'Fretes', to: '/shipping-methods', icon: Truck, permission: 'shipping:read', group: 'Vendas' },

  { label: 'Relatórios', to: '/reports', icon: BarChart3, permission: 'report:read', group: 'Gestão' },
  { label: 'Usuários', to: '/users', icon: Users, permission: 'user:read', group: 'Gestão' },
  { label: 'Perfis', to: '/roles', icon: ShieldCheck, permission: 'role:read', group: 'Gestão' },
  { label: 'Empresas', to: '/companies', icon: Building2, permission: 'company:manage_all', group: 'Gestão' },
  { label: 'Auditoria', to: '/audit', icon: ScrollText, permission: 'audit:read', group: 'Gestão' },
  { label: 'Configurações', to: '/settings', icon: Settings, permission: 'settings:read', group: 'Gestão' },
];
