import { CrudPage } from './crud';
import { Badge } from '@/ui/primitives';
import { money } from '@/lib/format';

const statusBadge = (status: string) => {
  const map: Record<string, 'success' | 'warning' | 'secondary' | 'destructive'> = {
    active: 'success',
    draft: 'warning',
    archived: 'secondary',
    inactive: 'secondary',
    blocked: 'destructive',
    invited: 'warning',
  };
  return <Badge variant={map[status] ?? 'secondary'}>{status}</Badge>;
};

export function ProductsPage() {
  return (
    <CrudPage
      title="Produtos"
      description="Catálogo de produtos da loja"
      resource="/platform/products"
      permissionPrefix="product"
      columns={[
        { key: 'name', header: 'Nome' },
        { key: 'sku', header: 'SKU' },
        { key: 'price', header: 'Preço', render: (r: any) => money(r.price) },
        { key: 'status', header: 'Status', render: (r: any) => statusBadge(r.status) },
      ]}
      fields={[
        { name: 'name', label: 'Nome', required: true, colSpan: 2 },
        { name: 'sku', label: 'SKU', required: true },
        { name: 'status', label: 'Status', type: 'select', options: [{ value: 'draft', label: 'Rascunho' }, { value: 'active', label: 'Ativo' }, { value: 'archived', label: 'Arquivado' }] },
        { name: 'price', label: 'Preço (R$)', type: 'money', required: true },
        { name: 'compareAtPrice', label: 'Preço comparativo (R$)', type: 'money' },
        { name: 'weightG', label: 'Peso (g)', type: 'number' },
        { name: 'shortDescription', label: 'Descrição curta' },
        { name: 'description', label: 'Descrição', type: 'textarea' },
      ]}
    />
  );
}

export function CategoriesPage() {
  return (
    <CrudPage
      title="Categorias"
      resource="/platform/categories"
      permissionPrefix="category"
      columns={[
        { key: 'name', header: 'Nome' },
        { key: 'slug', header: 'Slug' },
        { key: 'isActive', header: 'Ativa', render: (r: any) => (r.isActive ? <Badge variant="success">Sim</Badge> : <Badge variant="secondary">Não</Badge>) },
      ]}
      fields={[
        { name: 'name', label: 'Nome', required: true, colSpan: 2 },
        { name: 'description', label: 'Descrição', type: 'textarea' },
        { name: 'isActive', label: 'Ativa', type: 'checkbox' },
      ]}
    />
  );
}

export function BrandsPage() {
  return (
    <CrudPage
      title="Marcas"
      resource="/platform/brands"
      permissionPrefix="brand"
      columns={[
        { key: 'name', header: 'Nome' },
        { key: 'slug', header: 'Slug' },
        { key: 'isActive', header: 'Ativa', render: (r: any) => (r.isActive ? <Badge variant="success">Sim</Badge> : <Badge variant="secondary">Não</Badge>) },
      ]}
      fields={[
        { name: 'name', label: 'Nome', required: true, colSpan: 2 },
        { name: 'isActive', label: 'Ativa', type: 'checkbox' },
      ]}
    />
  );
}

export function CustomersPage() {
  return (
    <CrudPage
      title="Clientes"
      resource="/platform/customers"
      permissionPrefix="customer"
      columns={[
        { key: 'name', header: 'Nome' },
        { key: 'email', header: 'E-mail' },
        { key: 'document', header: 'Documento' },
        { key: 'phone', header: 'Telefone' },
      ]}
      fields={[
        { name: 'type', label: 'Tipo', type: 'select', options: [{ value: 'person', label: 'Pessoa Física' }, { value: 'company', label: 'Pessoa Jurídica' }] },
        { name: 'name', label: 'Nome', required: true },
        { name: 'email', label: 'E-mail', type: 'email' },
        { name: 'document', label: 'CPF/CNPJ' },
        { name: 'phone', label: 'Telefone' },
        { name: 'notes', label: 'Observações', type: 'textarea' },
      ]}
    />
  );
}

export function CouponsPage() {
  return (
    <CrudPage
      title="Cupons"
      resource="/platform/coupons"
      permissionPrefix="coupon"
      columns={[
        { key: 'code', header: 'Código' },
        { key: 'type', header: 'Tipo' },
        { key: 'value', header: 'Valor' },
        { key: 'usedCount', header: 'Usos', render: (r: any) => `${r.usedCount}/${r.maxUses || '∞'}` },
        { key: 'isActive', header: 'Ativo', render: (r: any) => (r.isActive ? <Badge variant="success">Sim</Badge> : <Badge variant="secondary">Não</Badge>) },
      ]}
      fields={[
        { name: 'code', label: 'Código', required: true },
        { name: 'type', label: 'Tipo', type: 'select', required: true, options: [{ value: 'percent', label: 'Percentual (%)' }, { value: 'fixed', label: 'Fixo (centavos)' }, { value: 'free_shipping', label: 'Frete grátis' }] },
        { name: 'value', label: 'Valor (% ou centavos)', type: 'number' },
        { name: 'minOrderTotal', label: 'Pedido mínimo (R$)', type: 'money' },
        { name: 'maxUses', label: 'Limite de usos (0 = ∞)', type: 'number' },
        { name: 'maxUsesPerCustomer', label: 'Limite por cliente', type: 'number' },
        { name: 'isActive', label: 'Ativo', type: 'checkbox' },
      ]}
    />
  );
}

export function CarriersPage() {
  return (
    <CrudPage
      title="Transportadoras"
      resource="/platform/carriers"
      permissionPrefix="carrier"
      columns={[
        { key: 'name', header: 'Nome' },
        { key: 'document', header: 'Documento' },
        { key: 'contact', header: 'Contato' },
      ]}
      fields={[
        { name: 'name', label: 'Nome', required: true, colSpan: 2 },
        { name: 'document', label: 'Documento' },
        { name: 'contact', label: 'Contato' },
        { name: 'isActive', label: 'Ativa', type: 'checkbox' },
      ]}
    />
  );
}

export function WarehousesPage() {
  return (
    <CrudPage
      title="Depósitos"
      resource="/platform/warehouses"
      permissionPrefix="warehouse"
      columns={[
        { key: 'name', header: 'Nome' },
        { key: 'code', header: 'Código' },
        { key: 'isDefault', header: 'Padrão', render: (r: any) => (r.isDefault ? <Badge variant="success">Sim</Badge> : '—') },
      ]}
      fields={[
        { name: 'name', label: 'Nome', required: true },
        { name: 'code', label: 'Código', required: true },
        { name: 'isDefault', label: 'Padrão', type: 'checkbox' },
        { name: 'isActive', label: 'Ativo', type: 'checkbox' },
      ]}
    />
  );
}

export function ShippingMethodsPage() {
  return (
    <CrudPage
      title="Métodos de Frete"
      resource="/platform/shipping-methods"
      permissionPrefix="shipping"
      columns={[
        { key: 'name', header: 'Nome' },
        { key: 'type', header: 'Tipo' },
        { key: 'price', header: 'Preço', render: (r: any) => money(r.price) },
        { key: 'estimatedDays', header: 'Prazo (dias)' },
      ]}
      fields={[
        { name: 'name', label: 'Nome', required: true },
        { name: 'type', label: 'Tipo', type: 'select', required: true, options: [{ value: 'flat', label: 'Fixo' }, { value: 'weight', label: 'Por peso' }, { value: 'region', label: 'Por região' }, { value: 'free', label: 'Grátis' }, { value: 'calculated', label: 'Calculado' }] },
        { name: 'price', label: 'Preço (R$)', type: 'money' },
        { name: 'estimatedDays', label: 'Prazo (dias)', type: 'number' },
        { name: 'isActive', label: 'Ativo', type: 'checkbox' },
      ]}
    />
  );
}
