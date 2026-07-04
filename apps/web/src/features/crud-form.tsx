import { useForm } from 'react-hook-form';
import { Button, Input, Select, Textarea, Spinner } from '@/ui/primitives';
import { Field } from '@/ui/components';

export interface FieldConfig {
  name: string;
  label: string;
  type?: 'text' | 'number' | 'money' | 'select' | 'textarea' | 'checkbox' | 'email';
  options?: { value: string; label: string }[];
  required?: boolean;
  placeholder?: string;
  colSpan?: 1 | 2;
}

/** Generic form driven by field config. Money fields convert reais <-> cents. Server Zod is the source of truth. */
export function CrudForm({ fields, initial, onSubmit, loading, onCancel }: { fields: FieldConfig[]; initial?: Record<string, unknown>; onSubmit: (values: Record<string, unknown>) => void; loading?: boolean; onCancel?: () => void }) {
  const defaults: Record<string, unknown> = {};
  for (const f of fields) {
    const v = initial?.[f.name];
    if (f.type === 'money' && typeof v === 'number') defaults[f.name] = (v / 100).toString();
    else if (f.type === 'checkbox') defaults[f.name] = !!v;
    else defaults[f.name] = v ?? '';
  }

  const { register, handleSubmit, formState } = useForm({ defaultValues: defaults });

  const submit = handleSubmit((raw) => {
    const values: Record<string, unknown> = {};
    for (const f of fields) {
      let val = raw[f.name];
      if (f.type === 'money') val = Math.round(parseFloat(String(val || 0)) * 100);
      else if (f.type === 'number') val = val === '' ? undefined : Number(val);
      else if (f.type === 'checkbox') val = !!val;
      else if (val === '') val = undefined;
      if (val !== undefined) values[f.name] = val;
    }
    onSubmit(values);
  });

  return (
    <form onSubmit={submit} className="flex h-full flex-col">
      <div className="flex-1 space-y-4">
        {fields.map((f) =>
          f.type === 'checkbox' ? (
            <label key={f.name} className="flex cursor-pointer items-center gap-2.5 rounded-md border border-border bg-muted/30 px-3 py-2.5 text-sm">
              <input type="checkbox" {...register(f.name)} className="h-4 w-4 rounded border-input accent-[hsl(var(--primary))]" />
              <span className="font-medium">{f.label}</span>
            </label>
          ) : (
            <Field key={f.name} label={f.label} required={f.required} error={formState.errors[f.name]?.message as string}>
              {f.type === 'select' ? (
                <Select {...register(f.name, { required: f.required && 'Obrigatório' })}>
                  <option value="">Selecione...</option>
                  {f.options?.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </Select>
              ) : f.type === 'textarea' ? (
                <Textarea {...register(f.name, { required: f.required && 'Obrigatório' })} placeholder={f.placeholder} />
              ) : (
                <Input
                  type={f.type === 'money' || f.type === 'number' ? 'number' : f.type === 'email' ? 'email' : 'text'}
                  step={f.type === 'money' ? '0.01' : undefined}
                  {...register(f.name, { required: f.required && 'Obrigatório' })}
                  placeholder={f.placeholder}
                />
              )}
            </Field>
          ),
        )}
      </div>

      <div className="mt-6 flex justify-end gap-2 border-t border-border pt-4">
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancelar
          </Button>
        )}
        <Button type="submit" disabled={loading}>
          {loading && <Spinner className="h-4 w-4" />}
          {loading ? 'Salvando...' : 'Salvar'}
        </Button>
      </div>
    </form>
  );
}
