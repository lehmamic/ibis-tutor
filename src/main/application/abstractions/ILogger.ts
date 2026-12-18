export const LOG_LEVELS = ['debug', 'info', 'warn', 'error'] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

export type LogArea =
  | 'startup'
  | 'claude'
  | 'antigravity'
  | 'codex'
  | 'jobs'
  | 'practice'
  | 'migrations'
  | 'updates'
  | 'events'
  | 'requests'
  | 'storage'
  | 'settings'
  | 'setup'
  | 'ibis'
  | 'renderer'
  | 'crash'
  | 'log'
  | 'feedback';

export type LogValue = string | number | boolean | null | undefined;

// Why only plain values: a whole object (a request input, a task) could carry the child's answers or texts.
export type LogFields = {
  kid?: string;
  correlationId?: string;
  durationMs?: number;
  // Why reserved: text of a conversation goes only here, so the log can hide it above debug and keep it on the computer.
  content?: string;
  [field: string]: LogValue;
};

export interface ILogger {
  debug(area: LogArea, event: string, fields?: LogFields): void;
  info(area: LogArea, event: string, fields?: LogFields): void;
  warn(area: LogArea, event: string, fields?: LogFields, error?: unknown): void;
  error(area: LogArea, event: string, fields?: LogFields, error?: unknown): void;
}
