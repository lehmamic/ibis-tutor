import { LOG_LEVELS, type LogArea, type LogFields, type LogLevel } from '../../application/abstractions/ILogger.ts';
import type { LogRedactor } from './LogRedactor.ts';

export type LogEntry = {
  time: Date;
  level: LogLevel;
  area: LogArea;
  event: string;
  fields?: LogFields;
  error?: unknown;
};

export type LoggedError = { name: string; message: string; code?: string; stack?: string };

export type LogRecord = {
  t: string;
  level: LogLevel;
  area: LogArea;
  event: string;
  fields: Record<string, string | number | boolean | null>;
  error?: LoggedError;
};

export const MAX_FIELD_LENGTH = 300;
export const MAX_CONTENT_LENGTH = 2000;
export const HIDDEN_CONTENT = '[hidden]';
export const MAX_MESSAGE_LENGTH = 500;
export const MAX_STACK_LINES = 20;
const MAX_EVENT_LENGTH = 80;

const cap = (text: string, max: number) => (text.length > max ? text.slice(0, max) + '…' : text);

const eventKey = (event: string) => cap(event.replace(/[^A-Za-z0-9._-]+/g, '_'), MAX_EVENT_LENGTH) || 'unnamed';

// Why only at debug: the text holds what the child wrote; whoever turns debug on reads it on this computer (ADR-033).
const contentOf = (value: unknown, level: LogLevel, redactor: LogRedactor): string =>
  level === 'debug' && typeof value === 'string' ? cap(redactor.redact(value), MAX_CONTENT_LENGTH) : HIDDEN_CONTENT;

function fieldsOf(fields: LogFields | undefined, level: LogLevel, redactor: LogRedactor): LogRecord['fields'] {
  const result: LogRecord['fields'] = {};
  for (const [name, value] of Object.entries(fields ?? {})) {
    if (value === undefined) continue;
    const key = eventKey(name);
    if (name === 'kid' && typeof value === 'string') result[key] = redactor.pseudonymOfKid(value);
    else if (name === 'content') result[key] = contentOf(value, level, redactor);
    else if (typeof value === 'string') result[key] = cap(redactor.redact(value), MAX_FIELD_LENGTH);
    else if (typeof value === 'number') result[key] = Number.isFinite(value) ? value : String(value);
    else if (typeof value === 'boolean' || value === null) result[key] = value;
    else result[key] = '[object]';
  }
  return result;
}

const textOf = (value: unknown): string => {
  if (typeof value === 'string') return value;
  if (value === null || value === undefined) return String(value);
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return '[object]';
};

export function errorOf(error: unknown, redactor: LogRedactor): LoggedError {
  const isError = error instanceof Error;
  const shape = (typeof error === 'object' && error !== null ? error : {}) as Partial<Error> & { code?: unknown };
  const message = isError || typeof shape.message === 'string' ? textOf(shape.message) : textOf(error);
  const firstLine = message.split('\n')[0];
  const logged: LoggedError = {
    name: cap(redactor.redact(typeof shape.name === 'string' ? shape.name : 'Error'), MAX_FIELD_LENGTH),
    message: cap(redactor.redact(firstLine), MAX_MESSAGE_LENGTH),
  };
  if (typeof shape.code === 'string' || typeof shape.code === 'number') logged.code = String(shape.code);
  if (typeof shape.stack === 'string') {
    const frames = shape.stack
      .split('\n')
      .filter((line) => /^\s*at\s/.test(line))
      .slice(0, MAX_STACK_LINES)
      .map((line) => cap(redactor.redact(line.trim()), MAX_FIELD_LENGTH));
    if (frames.length) logged.stack = frames.join('\n');
  }
  return logged;
}

export function toLogRecord(entry: LogEntry, redactor: LogRedactor): LogRecord {
  const record: LogRecord = {
    t: entry.time.toISOString(),
    level: entry.level,
    area: entry.area,
    event: eventKey(entry.event),
    fields: fieldsOf(entry.fields, entry.level, redactor),
  };
  if (entry.error !== undefined) record.error = errorOf(entry.error, redactor);
  return record;
}

export const toLogLine = (record: LogRecord): string => JSON.stringify(record);

const isLogRecord = (value: unknown): value is LogRecord =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as LogRecord).event === 'string' &&
  typeof (value as LogRecord).area === 'string' &&
  typeof (value as LogRecord).fields === 'object';

const levelOf = (level: string): LogLevel =>
  ((LOG_LEVELS as readonly string[]).find((known) => known === level) as LogLevel) ?? 'info';

// Why: electron-log writes its own notices (for example a log folder it cannot write) as plain text, not as our record.
export function recordOfTransport(data: unknown[], level: string, redactor: LogRedactor): LogRecord {
  if (isLogRecord(data[0])) return data[0];
  return toLogRecord(
    {
      time: new Date(),
      level: levelOf(level),
      area: 'log',
      event: 'electronLog.notice',
      fields: { text: data.map(textOf).join(' ') },
    },
    redactor,
  );
}

const fieldText = (value: string | number | boolean | null) =>
  typeof value === 'string' && /\s/.test(value) ? JSON.stringify(value) : String(value);

export function toConsoleText(record: LogRecord): string {
  const fields = Object.entries(record.fields).map(([name, value]) => `${name}=${fieldText(value)}`);
  const error = record.error ? [`${record.error.name}: ${record.error.message}`] : [];
  const stack = record.error?.stack && record.level === 'error' ? ['\n' + record.error.stack] : [];
  return [`[${record.area}] ${record.event}`, ...fields, ...error].join(' ') + stack.join('');
}
