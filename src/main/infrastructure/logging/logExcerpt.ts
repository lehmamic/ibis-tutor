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

function usualRecords(records: LogRecord[], now: Date): Set<LogRecord> {
  const since = now.getTime() - RECENT_MS;
  const problems = new Set(records.filter(isProblem).slice(-PROBLEMS_KEPT));
  const recent = records
    .filter((r) => !problems.has(r) && r.level !== 'debug' && Date.parse(r.t) >= since)
    .slice(-(MAX_EXCERPT_LINES - problems.size));
  return new Set([...problems, ...recent]);
}

const linesOf = (records: LogRecord[], kept: Set<LogRecord>) =>
  records
    .filter((r) => kept.has(r))
    .map(lineOf)
    .join('\n');

export function excerptOfRecords(records: LogRecord[], now: Date): string {
  return linesOf(records, usualRecords(records, now));
}

export function excerptOfKeys(records: KeyedLogRecord[], keys: string[], now: Date): string {
  const wanted = new Set(keys);
  const chosen = records.filter((r) => wanted.has(r.key));
  return linesOf(records, new Set<LogRecord>([...usualRecords(records, now), ...chosen]));
}
