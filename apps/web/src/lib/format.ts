export function money(cents: number, currency = 'BRL'): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency }).format((cents ?? 0) / 100);
}

export function date(epochMs?: number | null): string {
  if (!epochMs) return '—';
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(epochMs));
}

export function dateShort(epochMs?: number | null): string {
  if (!epochMs) return '—';
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short' }).format(new Date(epochMs));
}
