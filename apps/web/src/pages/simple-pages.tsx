import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/api';
import { PageHeader, DataTable } from '@/ui/components';
import { Card, CardContent, CardHeader, CardTitle, Spinner, Badge } from '@/ui/primitives';
import { money, date } from '@/lib/format';

export function AuditPage() {
  const { data, isLoading } = useQuery({ queryKey: ['audit'], queryFn: () => apiClient.get<{ data: any[] }>('/platform/audit-logs') });
  return (
    <div>
      <PageHeader title="Auditoria" description="Trilha de ações do sistema" />
      <DataTable
        columns={[
          { key: 'createdAt', header: 'Data', render: (r: any) => date(r.createdAt) },
          { key: 'action', header: 'Ação', render: (r: any) => <Badge variant="secondary">{r.action}</Badge> },
          { key: 'resource', header: 'Recurso' },
          { key: 'resourceId', header: 'ID do recurso', render: (r: any) => <span className="text-xs text-muted-foreground">{r.resourceId?.slice(0, 12) ?? '—'}</span> },
          { key: 'actorId', header: 'Ator', render: (r: any) => <span className="text-xs text-muted-foreground">{r.actorId?.slice(0, 12) ?? '—'}</span> },
        ]}
        data={data?.data ?? []}
        loading={isLoading}
      />
    </div>
  );
}

export function ReportsPage() {
  const { data, isLoading } = useQuery({ queryKey: ['report-sales'], queryFn: () => apiClient.get<{ data: any }>('/platform/reports/sales') });
  const d = data?.data;
  return (
    <div>
      <PageHeader title="Relatórios" description="Relatório de vendas" />
      {isLoading || !d ? (
        <div className="flex justify-center py-20"><Spinner className="h-8 w-8 text-primary" /></div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-3">
          <Card><CardContent className="p-6"><p className="text-sm text-muted-foreground">Pedidos</p><p className="mt-1 text-2xl font-bold">{d.orders}</p></CardContent></Card>
          <Card><CardContent className="p-6"><p className="text-sm text-muted-foreground">Receita</p><p className="mt-1 text-2xl font-bold">{money(d.revenue)}</p></CardContent></Card>
          <Card><CardContent className="p-6"><p className="text-sm text-muted-foreground">Descontos</p><p className="mt-1 text-2xl font-bold">{money(d.discounts)}</p></CardContent></Card>
        </div>
      )}
    </div>
  );
}

export function CompaniesPage() {
  const { data, isLoading } = useQuery({ queryKey: ['companies'], queryFn: () => apiClient.get<{ data: any[] }>('/platform/companies') });
  return (
    <div>
      <PageHeader title="Empresas" description="Todas as empresas da plataforma (admin)" />
      <DataTable
        columns={[
          { key: 'tradeName', header: 'Nome' },
          { key: 'cnpj', header: 'CNPJ' },
          { key: 'email', header: 'E-mail' },
          { key: 'status', header: 'Status', render: (r: any) => <Badge variant={r.status === 'active' ? 'success' : 'destructive'}>{r.status}</Badge> },
          { key: 'createdAt', header: 'Criada em', render: (r: any) => date(r.createdAt) },
        ]}
        data={data?.data ?? []}
        loading={isLoading}
      />
    </div>
  );
}
