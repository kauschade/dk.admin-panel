/** Minimal structured logger with trace correlation. Swap for pino/OTel later. */
type Level = 'debug' | 'info' | 'warn' | 'error';

export interface LogContext {
  traceId?: string;
  companyId?: string;
  userId?: string;
  [key: string]: unknown;
}

function emit(level: Level, service: string, message: string, ctx?: LogContext) {
  const line = {
    ts: new Date().toISOString(),
    level,
    service,
    message,
    ...ctx,
  };
  const out = level === 'error' || level === 'warn' ? console.error : console.log;
  out(JSON.stringify(line));
}

export function createLogger(service: string) {
  return {
    debug: (msg: string, ctx?: LogContext) => emit('debug', service, msg, ctx),
    info: (msg: string, ctx?: LogContext) => emit('info', service, msg, ctx),
    warn: (msg: string, ctx?: LogContext) => emit('warn', service, msg, ctx),
    error: (msg: string, ctx?: LogContext) => emit('error', service, msg, ctx),
  };
}

export type Logger = ReturnType<typeof createLogger>;
