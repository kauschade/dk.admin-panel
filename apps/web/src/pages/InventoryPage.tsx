import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient, ApiError } from '@/lib/api';
import { useAuth } from '@/app/auth';
import { useToast } from '@/ui/toast';
import { Button, Input, Select, Badge } from '@/ui/primitives';
import { PageHeader, DataTable, Field } from '@/ui/components';
import { Sheet } from '@/ui/sheet';

export function InventoryPage() {
  const qc = useQueryClient();
  const { can } = useAuth();
  const toast = useToast();
  const [adjusting, setAdjusting] = useState<any | null>(null);

  const { data, isLoading } = useQuery({ queryKey: ['inventory'], queryFn: () => apiClient.get<{ data: any[] }>('/platform/inventory') });

  const adjust = useMutation({
    mutationFn: (body: any) => apiClient.post('/platform/inventory/adjust', body),
    onSuccess: () => { toast('Estoque ajustado', 'success'); setAdjusting(null); qc.invalidateQueries({ queryKey: ['inventory'] }); },
    onError: (e: ApiError) => toast(e.message, 'error'),
  });

  return (
    <div>
      <PageHeader title="Estoque" description="Saldos por produto e depósito" />
      <DataTable
        columns={[
          { key: 'productName', header: 'Produto' },
          { key: 'sku', header: 'SKU' },
          { key: 'warehouseName', header: 'Depósito' },
          { key: 'quantity', header: 'Quantidade' },
          { key: 'reserved', header: 'Reservado' },
          { key: 'available', header: 'Disponível', render: (r: any) => <Badge variant={r.available <= r.minStock ? 'warning' : 'success'}>{r.available}</Badge> },
          { key: '_a', header: '', className: 'text-right', render: (r: any) => (can('inventory:adjust') ? <Button variant="outline" size="sm" onClick={() => setAdjusting(r)}>Ajustar</Button> : null) },
        ]}
        data={data?.data ?? []}
        loading={isLoading}
      />

      {adjusting && (
        <AdjustDialog item={adjusting} onClose={() => setAdjusting(null)} onSubmit={(body) => adjust.mutate({ warehouseId: adjusting.warehouseId, variantId: adjusting.variantId, ...body })} loading={adjust.isPending} />
      )}
    </div>
  );
}

function AdjustDialog({ item, onClose, onSubmit, loading }: { item: any; onClose: () => void; onSubmit: (b: any) => void; loading?: boolean }) {
  const [type, setType] = useState('in');
  const [quantity, setQuantity] = useState(1);
  const [reason, setReason] = useState('');
  return (
    <Sheet open onClose={onClose} title="Ajustar estoque" description={item.productName}>
      <div className="space-y-4">
        <Field label="Tipo">
          <Select value={type} onChange={(e) => setType(e.target.value)}>
            <option value="in">Entrada</option>
            <option value="out">Saída</option>
            <option value="adjust">Ajuste (definir total)</option>
          </Select>
        </Field>
        <Field label="Quantidade" required><Input type="number" min={1} value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} /></Field>
        <Field label="Motivo"><Input value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
        <div className="flex justify-end">
          <Button onClick={() => onSubmit({ type, quantity: Number(quantity), reason })} disabled={loading}>{loading ? 'Salvando...' : 'Ajustar'}</Button>
        </div>
      </div>
    </Sheet>
  );
}
