import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient, ApiError } from '@/lib/api';
import { useAuth } from '@/app/auth';
import { useToast } from '@/ui/toast';
import { Button, Input, Card, CardContent, CardHeader, CardTitle, Badge } from '@/ui/primitives';
import { PageHeader, Field } from '@/ui/components';

export function SettingsPage() {
  const qc = useQueryClient();
  const { can } = useAuth();
  const toast = useToast();
  const { data } = useQuery({ queryKey: ['company-me'], queryFn: () => apiClient.get<{ data: any }>('/platform/companies/me/info') });
  const c = data?.data;

  const [form, setForm] = useState({ tradeName: '', email: '', phone: '' });
  useEffect(() => {
    if (c) setForm({ tradeName: c.tradeName ?? '', email: c.email ?? '', phone: c.phone ?? '' });
  }, [c]);

  const save = useMutation({
    mutationFn: () => apiClient.patch('/platform/companies/me/info', form),
    onSuccess: () => { toast('Configurações salvas', 'success'); qc.invalidateQueries({ queryKey: ['company-me'] }); },
    onError: (e: ApiError) => toast(e.message, 'error'),
  });

  return (
    <div className="max-w-2xl">
      <PageHeader title="Configurações" description="Dados e parâmetros da empresa" />

      <Card className="mb-6">
        <CardHeader><CardTitle>Dados da empresa</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <Field label="Nome fantasia"><Input value={form.tradeName} onChange={(e) => setForm({ ...form, tradeName: e.target.value })} disabled={!can('company:update')} /></Field>
          <Field label="E-mail"><Input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} disabled={!can('company:update')} /></Field>
          <Field label="Telefone"><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} disabled={!can('company:update')} /></Field>
          {can('company:update') && (
            <div className="flex justify-end">
              <Button onClick={() => save.mutate()} disabled={save.isPending}>{save.isPending ? 'Salvando...' : 'Salvar'}</Button>
            </div>
          )}
        </CardContent>
      </Card>

      {c?.eligibility && (
        <Card>
          <CardHeader><CardTitle>Plano & Licença</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex justify-between"><span className="text-muted-foreground">Plano</span><span className="font-medium">{c.eligibility.plan?.name ?? '—'}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Licença</span><Badge variant={c.eligibility.licenseValid ? 'success' : 'destructive'}>{c.eligibility.licenseValid ? 'Válida' : 'Inválida'}</Badge></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Assentos (usuários)</span><span className="font-medium">{c.eligibility.seats}</span></div>
            <div className="mt-2">
              <p className="mb-1 text-muted-foreground">Recursos liberados</p>
              <div className="flex flex-wrap gap-1">
                {Object.entries(c.eligibility.features).map(([k, v]) => (
                  <Badge key={k} variant={v ? 'success' : 'secondary'}>{k}</Badge>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
