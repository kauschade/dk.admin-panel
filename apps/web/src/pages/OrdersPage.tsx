import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { apiClient, ApiError } from '@/lib/api';
import { useAuth } from '@/app/auth';
import { useToast } from '@/ui/toast';
import { Button, Input, Select, Badge, Card } from '@/ui/primitives';
import { PageHeader, DataTable, Field } from '@/ui/components';
import { Sheet } from '@/ui/sheet';
import { money, date } from '@/lib/format';

const STATUS_ACTIONS: Record<string, { to: string; label: string; perm: string }[]> = {
  pending: [{ to: 'paid', label: 'Marcar pago', perm: 'order:change_status' }, { to: 'canceled', label: 'Cancelar', perm: 'order:cancel' }],
  paid: [{ to: 'processing', label: 'Processar', perm: 'order:change_status' }, { to: 'refunded', label: 'Estornar', perm: 'order:refund' }, { to: 'canceled', label: 'Cancelar', perm: 'order:cancel' }],
  processing: [{ to: 'shipped', label: 'Enviar', perm: 'order:change_status' }, { to: 'canceled', label: 'Cancelar', perm: 'order:cancel' }],
  shipped: [{ to: 'delivered', label: 'Entregue', perm: 'order:change_status' }],
  delivered: [{ to: 'refunded', label: 'Estornar', perm: 'order:refund' }],
};

export function OrdersPage() {
  const qc = useQueryClient();
  const { can } = useAuth();
  const toast = useToast();
  const [detailId, setDetailId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const { data, isLoading } = useQuery({ queryKey: ['orders'], queryFn: () => apiClient.get<{ data: any[] }>('/platform/orders?limit=50') });

  const statusMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => apiClient.post(`/platform/orders/${id}/status`, { status }),
    onSuccess: () => {
      toast('Status atualizado', 'success');
      qc.invalidateQueries({ queryKey: ['orders'] });
      qc.invalidateQueries({ queryKey: ['order', detailId] });
    },
    onError: (e: ApiError) => toast(e.message, 'error'),
  });

  return (
    <div>
      <PageHeader
        title="Pedidos"
        description="Gestão de pedidos de venda"
        actions={can('order:create') ? <Button onClick={() => setCreating(true)}><Plus className="h-4 w-4" /> Novo pedido</Button> : undefined}
      />

      <DataTable
        columns={[
          { key: 'number', header: 'Número', render: (r: any) => `#${r.number}` },
          { key: 'status', header: 'Status', render: (r: any) => <Badge variant="secondary">{r.status}</Badge> },
          { key: 'paymentStatus', header: 'Pagamento', render: (r: any) => <Badge variant={r.paymentStatus === 'paid' ? 'success' : 'warning'}>{r.paymentStatus}</Badge> },
          { key: 'grandTotal', header: 'Total', render: (r: any) => money(r.grandTotal) },
          { key: 'createdAt', header: 'Data', render: (r: any) => date(r.createdAt) },
        ]}
        data={data?.data ?? []}
        loading={isLoading}
        onRowClick={(r: any) => setDetailId(r.id)}
      />

      {detailId && <OrderDetail id={detailId} onClose={() => setDetailId(null)} onStatus={(status) => statusMut.mutate({ id: detailId, status })} />}
      {creating && <CreateOrder onClose={() => setCreating(false)} onCreated={() => { setCreating(false); qc.invalidateQueries({ queryKey: ['orders'] }); }} />}
    </div>
  );
}

function OrderDetail({ id, onClose, onStatus }: { id: string; onClose: () => void; onStatus: (status: string) => void }) {
  const { can } = useAuth();
  const { data } = useQuery({ queryKey: ['order', id], queryFn: () => apiClient.get<{ data: any }>(`/platform/orders/${id}`) });
  const o = data?.data;
  const actions = o ? STATUS_ACTIONS[o.status] ?? [] : [];

  return (
    <Sheet open onClose={onClose} title={o ? `Pedido #${o.number}` : 'Pedido'} description="Detalhes e ações do pedido" width="lg">
      {!o ? (
        <p className="text-sm text-muted-foreground">Carregando...</p>
      ) : (
        <div className="space-y-4">
          <div className="flex gap-2">
            <Badge variant="secondary">{o.status}</Badge>
            <Badge variant={o.paymentStatus === 'paid' ? 'success' : 'warning'}>{o.paymentStatus}</Badge>
          </div>

          <div className="rounded-md border">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/50 text-left">
                  <th className="px-3 py-2">Produto</th>
                  <th className="px-3 py-2">Qtd</th>
                  <th className="px-3 py-2">Unit.</th>
                  <th className="px-3 py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {o.items.map((it: any) => (
                  <tr key={it.id} className="border-b last:border-0">
                    <td className="px-3 py-2">{it.productName}</td>
                    <td className="px-3 py-2">{it.quantity}</td>
                    <td className="px-3 py-2">{money(it.unitPrice)}</td>
                    <td className="px-3 py-2 text-right">{money(it.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="ml-auto w-56 space-y-1 text-sm">
            <div className="flex justify-between"><span className="text-muted-foreground">Subtotal</span><span>{money(o.subtotal)}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Desconto</span><span>-{money(o.discountTotal)}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Frete</span><span>{money(o.shippingTotal)}</span></div>
            <div className="flex justify-between border-t pt-1 font-semibold"><span>Total</span><span>{money(o.grandTotal)}</span></div>
          </div>

          <div>
            <p className="mb-2 text-sm font-medium">Histórico</p>
            <div className="space-y-1 text-xs text-muted-foreground">
              {o.history.map((h: any) => (
                <div key={h.id}>{date(h.createdAt)} — {h.fromStatus ?? 'novo'} → {h.toStatus}</div>
              ))}
            </div>
          </div>

          {actions.length > 0 && (
            <div className="flex flex-wrap gap-2 border-t pt-4">
              {actions.filter((a) => can(a.perm)).map((a) => (
                <Button key={a.to} size="sm" variant={a.to === 'canceled' || a.to === 'refunded' ? 'destructive' : 'default'} onClick={() => onStatus(a.to)}>
                  {a.label}
                </Button>
              ))}
            </div>
          )}
        </div>
      )}
    </Sheet>
  );
}

function CreateOrder({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const toast = useToast();
  const [customerId, setCustomerId] = useState('');
  const [variantId, setVariantId] = useState('');
  const [quantity, setQuantity] = useState(1);

  const { data: customers } = useQuery({ queryKey: ['customers-select'], queryFn: () => apiClient.get<{ data: any[] }>('/platform/customers?limit=100') });
  const { data: products } = useQuery({ queryKey: ['products-select'], queryFn: () => apiClient.get<{ data: any[] }>('/platform/products?limit=100') });
  const { data: productDetail } = useQuery({
    queryKey: ['product-variants', products?.data?.[0]?.id],
    queryFn: () => apiClient.get<{ data: any }>(`/platform/products/${products!.data[0].id}`),
    enabled: !!products?.data?.length,
  });

  const variants: any[] = productDetail?.data?.variants ?? [];

  const create = useMutation({
    mutationFn: () => apiClient.post('/platform/orders', { customerId, items: [{ variantId, quantity: Number(quantity) }] }, { 'idempotency-key': crypto.randomUUID() }),
    onSuccess: () => {
      toast('Pedido criado', 'success');
      onCreated();
    },
    onError: (e: ApiError) => toast(e.message, 'error'),
  });

  return (
    <Sheet open onClose={onClose} title="Novo pedido" description="Crie um pedido de venda">
      <div className="space-y-4">
        <Field label="Cliente" required>
          <Select value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
            <option value="">Selecione...</option>
            {customers?.data?.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </Select>
        </Field>
        <Field label="Produto (variante)" required>
          <Select value={variantId} onChange={(e) => setVariantId(e.target.value)}>
            <option value="">Selecione...</option>
            {variants.map((v) => (
              <option key={v.id} value={v.id}>{v.sku} — {money(v.price)}</option>
            ))}
          </Select>
        </Field>
        <Field label="Quantidade" required>
          <Input type="number" min={1} value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} />
        </Field>
        <div className="flex justify-end">
          <Button onClick={() => create.mutate()} disabled={!customerId || !variantId || create.isPending}>
            {create.isPending ? 'Criando...' : 'Criar pedido'}
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">Nota: o seletor de variante lista o primeiro produto para fins de demonstração.</p>
      </div>
    </Sheet>
  );
}
