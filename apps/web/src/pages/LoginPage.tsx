import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { loginSchema, type LoginInput } from '@dk/contracts';
import { Store, Moon, Sun, ShieldCheck, Boxes, BarChart3 } from 'lucide-react';
import { useAuth } from '@/app/auth';
import { useTheme } from '@/app/theme';
import { useToast } from '@/ui/toast';
import { Button, Input, Spinner } from '@/ui/primitives';
import { Field } from '@/ui/components';
import { ApiError } from '@/lib/api';

export function LoginPage() {
  const { login } = useAuth();
  const { theme, toggle } = useTheme();
  const navigate = useNavigate();
  const toast = useToast();
  const [loading, setLoading] = useState(false);
  const { register, handleSubmit, formState } = useForm<LoginInput>({ resolver: zodResolver(loginSchema) });

  const onSubmit = handleSubmit(async (values) => {
    setLoading(true);
    try {
      await login(values.email, values.password);
      navigate('/');
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Falha no login', 'error');
    } finally {
      setLoading(false);
    }
  });

  return (
    <div className="flex h-full">
      {/* Brand panel */}
      <div className="relative hidden w-1/2 flex-col justify-between overflow-hidden bg-gradient-to-br from-primary via-indigo-600 to-violet-700 p-12 text-white lg:flex">
        <div className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-white/10 blur-3xl" />
        <div className="absolute -bottom-32 -left-16 h-96 w-96 rounded-full bg-white/10 blur-3xl" />
        <div className="relative flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/15 backdrop-blur">
            <Store className="h-5 w-5" />
          </div>
          <span className="text-lg font-bold tracking-tight">DK Admin</span>
        </div>
        <div className="relative space-y-6">
          <h2 className="text-3xl font-bold leading-tight">
            Sua plataforma de e-commerce,<br />completa e multiempresa.
          </h2>
          <div className="space-y-3 text-white/90">
            {[
              { icon: Boxes, text: 'Catálogo, estoque e pedidos em um só lugar' },
              { icon: ShieldCheck, text: 'Segurança e permissões por perfil (RBAC)' },
              { icon: BarChart3, text: 'Relatórios e visão do negócio em tempo real' },
            ].map((f) => (
              <div key={f.text} className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/15">
                  <f.icon className="h-4 w-4" />
                </div>
                <span className="text-sm">{f.text}</span>
              </div>
            ))}
          </div>
        </div>
        <p className="relative text-xs text-white/60">© {new Date().getFullYear()} DK Admin — Multi-Tenant SaaS</p>
      </div>

      {/* Form panel */}
      <div className="relative flex w-full flex-col items-center justify-center bg-background px-6 lg:w-1/2">
        <Button variant="ghost" size="icon" onClick={toggle} className="absolute right-4 top-4" title="Alternar tema">
          {theme === 'dark' ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
        </Button>

        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-lg bg-gradient-to-br from-primary to-indigo-400 text-primary-foreground">
              <Store className="h-6 w-6" />
            </div>
          </div>
          <h1 className="text-2xl font-bold tracking-tight">Bem-vindo de volta</h1>
          <p className="mt-1 text-sm text-muted-foreground">Entre com suas credenciais para acessar o painel.</p>

          <form onSubmit={onSubmit} className="mt-8 space-y-4">
            <Field label="E-mail" required error={formState.errors.email?.message}>
              <Input type="email" placeholder="voce@empresa.com" autoComplete="email" {...register('email')} />
            </Field>
            <Field label="Senha" required error={formState.errors.password?.message}>
              <Input type="password" placeholder="••••••••" autoComplete="current-password" {...register('password')} />
            </Field>
            <Button type="submit" className="w-full" size="lg" disabled={loading}>
              {loading && <Spinner className="h-4 w-4" />}
              {loading ? 'Entrando...' : 'Entrar'}
            </Button>
          </form>

          <div className="mt-6 rounded-lg border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
            <p className="mb-1 font-medium text-foreground">Credenciais de demonstração</p>
            <p>admin@demo.com · Admin@123</p>
            <p>super@platform.com · Super@123</p>
          </div>
        </div>
      </div>
    </div>
  );
}
