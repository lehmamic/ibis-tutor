import type { LogRecord } from './logEntry.ts';
import { type KeyedLogRecord, lineOf, parsedRecord } from './logRecords.ts';

export const RECENT_MS = 10 * 60_000;
export const PROBLEMS_KEPT = 20;
export const MAX_EXCERPT_LINES = 200;

const isProblem = (record: LogRecord) => record.level === 'warn' || record.level === 'error';

export function logExcerpt(lines: string[], now: Date): string {
  return excerptOfRecords(
    lines.map(parsedRecord).filter((r): r is LogRecord => r !== null),
    now,
  );
}

export function excerptOfRecords(records: LogRecord[], now: Date): string {
  const since = now.getTime() - RECENT_MS;
  const problems = new Set(records.filter(isProblem).slice(-PROBLEMS_KEPT));
  const recent = records
    .filter((r) => !problems.has(r) && r.level !== 'debug' && Date.parse(r.t) >= since)
    .slice(-(MAX_EXCERPT_LINES - problems.size));
  const kept = new Set([...problems, ...recent]);
  return records
    .filter((r) => kept.has(r))
    .map(lineOf)
    .join('\n');
}

export function excerptOfKeys(records: KeyedLogRecord[], keys: string[]): string {
  const wanted = new Set(keys);
  const chosen = keys.length
    ? records.filter((r) => wanted.has(r.key))
    : records.filter(isProblem).slice(-PROBLEMS_KEPT);
  return chosen.map(lineOf).join('\n');
}
