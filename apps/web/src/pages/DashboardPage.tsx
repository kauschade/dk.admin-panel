import { useQuery } from '@tanstack/react-query';
import { ShoppingCart, DollarSign, Users, Package } from 'lucide-react';
import { apiClient } from '@/lib/api';
import { PageHeader } from '@/ui/components';
import { Card, CardContent, CardHeader, CardTitle, Badge, Spinner } from '@/ui/primitives';
import { money, date } from '@/lib/format';

interface Dashboard {
  totalOrders: number;
  revenue: number;
  totalCustomers: number;
  totalProducts: number;
  ordersByStatus: { status: string; count: number }[];
  recentOrders: { id: string; number: number; status: string; grandTotal: number; createdAt: number }[];
}

const kpiCards = [
  { key: 'totalOrders', label: 'Pedidos', icon: ShoppingCart, fmt: (v: number) => String(v), color: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400' },
  { key: 'revenue', label: 'Faturamento', icon: DollarSign, fmt: (v: number) => money(v), color: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' },
  { key: 'totalCustomers', label: 'Clientes', icon: Users, fmt: (v: number) => String(v), color: 'bg-sky-500/10 text-sky-600 dark:text-sky-400' },
  { key: 'totalProducts', label: 'Produtos', icon: Package, fmt: (v: number) => String(v), color: 'bg-amber-500/10 text-amber-600 dark:text-amber-400' },
] as const;

export function DashboardPage() {
  const { data, isLoading } = useQuery({ queryKey: ['dashboard'], queryFn: () => apiClient.get<{ data: Dashboard }>('/platform/dashboard') });
  const d = data?.data;

  return (
    <div>
      <PageHeader title="Dashboard" description="Visão geral do seu negócio" />
      {isLoading || !d ? (
        <div className="flex justify-center py-20">
          <Spinner className="h-8 w-8 text-primary" />
        </div>
      ) : (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {kpiCards.map((k) => (
              <Card key={k.key}>
                <CardContent className="flex items-center justify-between p-6">
                  <div>
                    <p className="text-sm text-muted-foreground">{k.label}</p>
                    <p className="mt-1 text-2xl font-bold">{k.fmt(d[k.key] as number)}</p>
                  </div>
                  <div className={`flex h-12 w-12 items-center justify-center rounded-xl ${k.color}`}>
                    <k.icon className="h-6 w-6" />
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Pedidos por status</CardTitle>
              </CardHeader>
              <CardContent>
                {d.ordersByStatus.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Sem pedidos ainda.</p>
                ) : (
                  <div className="space-y-2">
                    {d.ordersByStatus.map((s) => (
                      <div key={s.status} className="flex items-center justify-between">
                        <Badge variant="secondary">{s.status}</Badge>
                        <span className="font-medium">{s.count}</span>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Pedidos recentes</CardTitle>
              </CardHeader>
              <CardContent>
                {d.recentOrders.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Sem pedidos ainda.</p>
                ) : (
                  <div className="space-y-3">
                    {d.recentOrders.map((o) => (
                      <div key={o.id} className="flex items-center justify-between text-sm">
                        <div>
                          <p className="font-medium">#{o.number}</p>
                          <p className="text-xs text-muted-foreground">{date(o.createdAt)}</p>
                        </div>
                        <div className="text-right">
                          <p className="font-medium">{money(o.grandTotal)}</p>
                          <Badge variant="secondary">{o.status}</Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
