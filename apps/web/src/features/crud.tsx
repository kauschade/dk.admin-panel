import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Pencil, Trash2, Search } from 'lucide-react';
import { apiClient, ApiError } from '@/lib/api';
import { useAuth } from '@/app/auth';
import { useToast } from '@/ui/toast';
import { Button, Input, Card } from '@/ui/primitives';
import { PageHeader, DataTable, Field, type Column } from '@/ui/components';
import { ConfirmDialog } from '@/ui/dialog';
import { Sheet } from '@/ui/sheet';
import { CrudForm, type FieldConfig } from './crud-form';

export interface CrudConfig<T> {
  title: string;
  description?: string;
  resource: string; // api path segment, e.g. '/platform/products'
  permissionPrefix: string; // e.g. 'product'
  columns: Column<T>[];
  fields: FieldConfig[];
  searchable?: boolean;
  canCreate?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
}

interface ListResponse<T> {
  data: T[];
  meta?: { page: number; limit: number; total: number; totalPages: number };
}

export function CrudPage<T extends { id?: string }>(config: CrudConfig<T>) {
  const qc = useQueryClient();
  const { can } = useAuth();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<T | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<T | null>(null);

  const key = [config.resource, page, search];
  const { data, isLoading } = useQuery({
    queryKey: key,
    queryFn: () => apiClient.get<ListResponse<T>>(`${config.resource}?page=${page}&limit=20${search ? `&search=${encodeURIComponent(search)}` : ''}`),
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: [config.resource] });

  const createMut = useMutation({
    mutationFn: (body: unknown) => apiClient.post(config.resource, body),
    onSuccess: () => {
      toast('Registro criado', 'success');
      setCreating(false);
      invalidate();
    },
    onError: (e: ApiError) => toast(e.message, 'error'),
  });
  const updateMut = useMutation({
    mutationFn: ({ id, body }: { id: string; body: unknown }) => apiClient.patch(`${config.resource}/${id}`, body),
    onSuccess: () => {
      toast('Registro atualizado', 'success');
      setEditing(null);
      invalidate();
    },
    onError: (e: ApiError) => toast(e.message, 'error'),
  });
  const deleteMut = useMutation({
    mutationFn: (id: string) => apiClient.del(`${config.resource}/${id}`),
    onSuccess: () => {
      toast('Registro removido', 'success');
      setDeleting(null);
      invalidate();
    },
    onError: (e: ApiError) => toast(e.message, 'error'),
  });

  const showCreate = (config.canCreate ?? true) && can(`${config.permissionPrefix}:create`);
  const showEdit = (config.canEdit ?? true) && can(`${config.permissionPrefix}:update`);
  const showDelete = (config.canDelete ?? true) && can(`${config.permissionPrefix}:delete`);

  const actionCol: Column<T> = {
    key: '_actions',
    header: '',
    className: 'w-24 text-right',
    render: (row) => (
      <div className="flex justify-end gap-1">
        {showEdit && (
          <Button variant="ghost" size="icon" onClick={() => setEditing(row)}>
            <Pencil className="h-4 w-4" />
          </Button>
        )}
        {showDelete && (
          <Button variant="ghost" size="icon" onClick={() => setDeleting(row)}>
            <Trash2 className="h-4 w-4 text-destructive" />
          </Button>
        )}
      </div>
    ),
  };

  const columns = showEdit || showDelete ? [...config.columns, actionCol] : config.columns;

  return (
    <div>
      <PageHeader
        title={config.title}
        description={config.description}
        actions={
          showCreate ? (
            <Button onClick={() => setCreating(true)}>
              <Plus className="h-4 w-4" /> Novo
            </Button>
          ) : undefined
        }
      />

      {config.searchable !== false && (
        <Card className="mb-4 p-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input placeholder="Buscar..." value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} className="pl-9" />
          </div>
        </Card>
      )}

      <DataTable columns={columns} data={data?.data ?? []} loading={isLoading} />

      {data?.meta && data.meta.totalPages > 1 && (
        <div className="mt-4 flex items-center justify-between text-sm">
          <span className="text-muted-foreground">
            {data.meta.total} registros · página {data.meta.page}/{data.meta.totalPages}
          </span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Anterior
            </Button>
            <Button variant="outline" size="sm" disabled={page >= (data.meta.totalPages ?? 1)} onClick={() => setPage((p) => p + 1)}>
              Próxima
            </Button>
          </div>
        </div>
      )}

      <Sheet open={creating} onClose={() => setCreating(false)} title={`Novo ${config.title.replace(/s$/, '').toLowerCase()}`} description={`Preencha os campos para criar um registro.`}>
        <CrudForm fields={config.fields} onSubmit={(v) => createMut.mutate(v)} loading={createMut.isPending} onCancel={() => setCreating(false)} />
      </Sheet>

      <Sheet open={!!editing} onClose={() => setEditing(null)} title={`Editar ${config.title.replace(/s$/, '').toLowerCase()}`} description="Atualize as informações do registro.">
        {editing && <CrudForm fields={config.fields} initial={editing} onSubmit={(v) => updateMut.mutate({ id: editing.id!, body: v })} loading={updateMut.isPending} onCancel={() => setEditing(null)} />}
      </Sheet>

      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && deleteMut.mutate(deleting.id!)}
        title="Remover registro"
        description="Esta ação pode ser irreversível. Deseja continuar?"
        confirmLabel="Remover"
        loading={deleteMut.isPending}
      />
    </div>
  );
}
