import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Pencil } from 'lucide-react';
import { apiClient, ApiError } from '@/lib/api';
import { useAuth } from '@/app/auth';
import { useToast } from '@/ui/toast';
import { Button, Input, Badge } from '@/ui/primitives';
import { PageHeader, DataTable, Field } from '@/ui/components';
import { Sheet } from '@/ui/sheet';

export function RolesPage() {
  const qc = useQueryClient();
  const { can } = useAuth();
  const toast = useToast();
  const [editing, setEditing] = useState<any | null>(null);
  const [creating, setCreating] = useState(false);

  const { data, isLoading } = useQuery({ queryKey: ['roles'], queryFn: () => apiClient.get<{ data: any[] }>('/platform/roles') });
  const { data: perms } = useQuery({ queryKey: ['permissions'], queryFn: () => apiClient.get<{ data: any[] }>('/platform/permissions') });

  const invalidate = () => qc.invalidateQueries({ queryKey: ['roles'] });

  return (
    <div>
      <PageHeader title="Perfis" description="Perfis de acesso (RBAC)" actions={can('role:create') ? <Button onClick={() => setCreating(true)}><Plus className="h-4 w-4" /> Novo perfil</Button> : undefined} />
      <DataTable
        columns={[
          { key: 'name', header: 'Nome' },
          { key: 'scope', header: 'Escopo', render: (r: any) => <Badge variant="secondary">{r.scope}</Badge> },
          { key: 'isSystem', header: 'Sistema', render: (r: any) => (r.isSystem ? <Badge>Sistema</Badge> : '—') },
          { key: 'permissions', header: 'Permissões', render: (r: any) => `${r.permissions?.length ?? 0}` },
          {
            key: '_a', header: '', className: 'text-right',
            render: (r: any) => (!r.isSystem && can('role:update') ? <Button variant="ghost" size="icon" onClick={() => setEditing(r)}><Pencil className="h-4 w-4" /></Button> : null),
          },
        ]}
        data={data?.data ?? []}
        loading={isLoading}
      />

      {(creating || editing) && (
        <RoleForm
          role={editing}
          permissions={perms?.data ?? []}
          onClose={() => { setCreating(false); setEditing(null); }}
          onSaved={() => { toast('Perfil salvo', 'success'); setCreating(false); setEditing(null); invalidate(); }}
        />
      )}
    </div>
  );
}

function RoleForm({ role, permissions, onClose, onSaved }: { role?: any; permissions: any[]; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [name, setName] = useState(role?.name ?? '');
  const [selected, setSelected] = useState<string[]>(role?.permissions ?? []);

  const byResource = permissions.reduce((acc: Record<string, any[]>, p) => {
    (acc[p.resource] ??= []).push(p);
    return acc;
  }, {});

  const toggle = (key: string) => setSelected((s) => (s.includes(key) ? s.filter((x) => x !== key) : [...s, key]));
  const toggleResource = (keys: string[]) => setSelected((s) => (keys.every((k) => s.includes(k)) ? s.filter((k) => !keys.includes(k)) : [...new Set([...s, ...keys])]));

  const save = useMutation({
    mutationFn: () => (role ? apiClient.patch(`/platform/roles/${role.id}`, { name, permissions: selected }) : apiClient.post('/platform/roles', { name, permissions: selected })),
    onSuccess: onSaved,
    onError: (e: ApiError) => toast(e.message, 'error'),
  });

  return (
    <Sheet open onClose={onClose} title={role ? 'Editar perfil' : 'Novo perfil'} description="Defina o nome e as permissões do perfil." width="lg">
      <div className="space-y-4">
        <Field label="Nome" required><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <div>
          <p className="mb-2 text-sm font-medium">Permissões</p>
          <div className="max-h-80 space-y-3 overflow-y-auto rounded-md border p-3">
            {Object.entries(byResource).map(([resource, list]) => {
              const keys = list.map((p) => p.key);
              return (
                <div key={resource}>
                  <label className="flex items-center gap-2 text-sm font-medium">
                    <input type="checkbox" checked={keys.every((k) => selected.includes(k))} onChange={() => toggleResource(keys)} className="h-4 w-4" />
                    {resource}
                  </label>
                  <div className="ml-6 mt-1 flex flex-wrap gap-3">
                    {list.map((p) => (
                      <label key={p.key} className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <input type="checkbox" checked={selected.includes(p.key)} onChange={() => toggle(p.key)} className="h-3.5 w-3.5" />
                        {p.action}
                      </label>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        <div className="flex justify-end">
          <Button onClick={() => save.mutate()} disabled={save.isPending || !name}>{save.isPending ? 'Salvando...' : 'Salvar'}</Button>
        </div>
      </div>
    </Sheet>
  );
}
