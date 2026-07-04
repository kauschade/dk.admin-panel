import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, Pencil } from 'lucide-react';
import { apiClient, ApiError } from '@/lib/api';
import { useAuth } from '@/app/auth';
import { useToast } from '@/ui/toast';
import { Button, Input, Badge } from '@/ui/primitives';
import { PageHeader, DataTable, Field } from '@/ui/components';
import { ConfirmDialog } from '@/ui/dialog';
import { Sheet } from '@/ui/sheet';
import { date } from '@/lib/format';

export function UsersPage() {
  const qc = useQueryClient();
  const { can } = useAuth();
  const toast = useToast();
  const [editing, setEditing] = useState<any | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<any | null>(null);

  const { data, isLoading } = useQuery({ queryKey: ['users'], queryFn: () => apiClient.get<{ data: any[] }>('/platform/users') });
  const { data: roles } = useQuery({ queryKey: ['roles'], queryFn: () => apiClient.get<{ data: any[] }>('/platform/roles') });

  const invalidate = () => qc.invalidateQueries({ queryKey: ['users'] });
  const del = useMutation({ mutationFn: (id: string) => apiClient.del(`/platform/users/${id}`), onSuccess: () => { toast('Usuário removido', 'success'); setDeleting(null); invalidate(); }, onError: (e: ApiError) => toast(e.message, 'error') });

  return (
    <div>
      <PageHeader title="Usuários" description="Operadores da empresa" actions={can('user:create') ? <Button onClick={() => setCreating(true)}><Plus className="h-4 w-4" /> Convidar</Button> : undefined} />
      <DataTable
        columns={[
          { key: 'name', header: 'Nome' },
          { key: 'email', header: 'E-mail' },
          { key: 'roles', header: 'Perfis', render: (r: any) => <div className="flex flex-wrap gap-1">{r.roles?.map((ro: any) => <Badge key={ro.id} variant="secondary">{ro.name}</Badge>)}</div> },
          { key: 'status', header: 'Status', render: (r: any) => <Badge variant={r.status === 'active' ? 'success' : r.status === 'blocked' ? 'destructive' : 'warning'}>{r.status}</Badge> },
          { key: 'lastLoginAt', header: 'Último acesso', render: (r: any) => date(r.lastLoginAt) },
          {
            key: '_a', header: '', className: 'text-right',
            render: (r: any) => (
              <div className="flex justify-end gap-1">
                {can('user:update') && <Button variant="ghost" size="icon" onClick={() => setEditing(r)}><Pencil className="h-4 w-4" /></Button>}
                {can('user:delete') && <Button variant="ghost" size="icon" onClick={() => setDeleting(r)}><Trash2 className="h-4 w-4 text-destructive" /></Button>}
              </div>
            ),
          },
        ]}
        data={data?.data ?? []}
        loading={isLoading}
      />

      {creating && <UserForm roles={roles?.data ?? []} onClose={() => setCreating(false)} onSaved={(msg) => { toast(msg, 'success'); setCreating(false); invalidate(); }} />}
      {editing && <UserForm user={editing} roles={roles?.data ?? []} onClose={() => setEditing(null)} onSaved={(msg) => { toast(msg, 'success'); setEditing(null); invalidate(); }} />}
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} onConfirm={() => del.mutate(deleting.id)} title="Remover usuário" description="O usuário perderá o acesso." confirmLabel="Remover" loading={del.isPending} />
    </div>
  );
}

function UserForm({ user, roles, onClose, onSaved }: { user?: any; roles: any[]; onClose: () => void; onSaved: (msg: string) => void }) {
  const toast = useToast();
  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [status, setStatus] = useState(user?.status ?? 'active');
  const [roleIds, setRoleIds] = useState<string[]>(user?.roles?.map((r: any) => r.id) ?? []);

  const toggle = (id: string) => setRoleIds((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const save = useMutation({
    mutationFn: async () => {
      if (user) return apiClient.patch(`/platform/users/${user.id}`, { name, phone, status, roleIds });
      return apiClient.post<{ inviteToken?: string }>('/platform/users', { name, email, phone, roleIds, sendInvite: true });
    },
    onSuccess: (res: any) => {
      if (!user && res?.inviteToken) toast(`Convite (dev): token ${res.inviteToken.slice(0, 12)}...`, 'info');
      onSaved(user ? 'Usuário atualizado' : 'Usuário convidado');
    },
    onError: (e: ApiError) => toast(e.message, 'error'),
  });

  return (
    <Sheet open onClose={onClose} title={user ? 'Editar usuário' : 'Convidar usuário'} description={user ? 'Atualize dados e perfis do usuário.' : 'Envie um convite e defina os perfis.'}>
      <div className="space-y-4">
        <Field label="Nome" required><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
        {!user && <Field label="E-mail" required><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>}
        <Field label="Telefone"><Input value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
        {user && (
          <Field label="Status">
            <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="active">Ativo</option>
              <option value="inactive">Inativo</option>
              <option value="blocked">Bloqueado</option>
            </select>
          </Field>
        )}
        <Field label="Perfis">
          <div className="space-y-1">
            {roles.map((r) => (
              <label key={r.id} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={roleIds.includes(r.id)} onChange={() => toggle(r.id)} className="h-4 w-4" />
                {r.name}
              </label>
            ))}
          </div>
        </Field>
        <div className="flex justify-end">
          <Button onClick={() => save.mutate()} disabled={save.isPending || !name || (!user && !email) || roleIds.length === 0}>
            {save.isPending ? 'Salvando...' : 'Salvar'}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
