import type { StoredLogEntry } from '../../application/abstractions/ILogFiles.ts';
import { LOG_LEVELS, type LogLevel } from '../../application/abstractions/ILogger.ts';
import { type LoggedError, type LogRecord, toConsoleText } from './logEntry.ts';

const isLevel = (level: unknown): level is LogLevel => (LOG_LEVELS as readonly unknown[]).includes(level);

const isPlainValue = (value: unknown) => value === null || ['string', 'number', 'boolean'].includes(typeof value);

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function fieldsOf(value: unknown): LogRecord['fields'] {
  if (!isObject(value)) return {};
  return Object.fromEntries(Object.entries(value).filter(([, v]) => isPlainValue(v))) as LogRecord['fields'];
}

function errorOf(value: unknown): LoggedError | undefined {
  if (!isObject(value) || typeof value.name !== 'string' || typeof value.message !== 'string') return undefined;
  const error: LoggedError = { name: value.name, message: value.message };
  if (typeof value.code === 'string') error.code = value.code;
  if (typeof value.stack === 'string') error.stack = value.stack;
  return error;
}

export function parsedRecord(line: string): LogRecord | null {
  let value: unknown;
  try {
    value = JSON.parse(line);
  } catch {
    // Why silent: a line cut by a crash is not JSON; readers leave it out.
    return null;
  }
  if (!isObject(value) || typeof value.t !== 'string' || Number.isNaN(Date.parse(value.t))) return null;
  if (typeof value.event !== 'string' || !isLevel(value.level)) return null;
  const record: LogRecord = {
    t: value.t,
    level: value.level,
    area: (typeof value.area === 'string' ? value.area : 'log') as LogRecord['area'],
    event: value.event,
    fields: fieldsOf(value.fields),
  };
  const error = errorOf(value.error);
  if (error) record.error = error;
  return record;
}

export const parsedRecords = (text: string): LogRecord[] =>
  text
    .split('\n')
    .map(parsedRecord)
    .filter((record): record is LogRecord => record !== null);

export const hasContent = (record: LogRecord): boolean => 'content' in record.fields;

const CONTENT_KEY = '"content":';

// Why also a broken line: a crash can cut an entry in the middle of its text.
export const lineHasContent = (line: string): boolean => {
  const record = parsedRecord(line);
  return record ? hasContent(record) : line.includes(CONTENT_KEY);
};

export type KeyedLogRecord = LogRecord & Pick<StoredLogEntry, 'key'>;

export function withKeys(records: LogRecord[]): KeyedLogRecord[] {
  const seen = new Map<string, number>();
  return records.map((record) => {
    const n = seen.get(record.t) ?? 0;
    seen.set(record.t, n + 1);
    return { ...record, key: `${record.t}#${n}` };
  });
}

export const lineOf = (record: LogRecord) =>
  `${record.t} ${record.level.toUpperCase()} ${toConsoleText({ ...record, fields: record.fields ?? {} }).split('\n')[0]}`;
