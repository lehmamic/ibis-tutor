import { type LogRecord, toConsoleText } from './logEntry.ts';

export const RECENT_MS = 10 * 60_000;
export const PROBLEMS_KEPT = 20;
export const MAX_EXCERPT_LINES = 200;

function parsed(line: string): LogRecord | null {
  try {
    const record = JSON.parse(line) as LogRecord;
    return typeof record?.t === 'string' && typeof record.event === 'string' && typeof record.level === 'string'
      ? record
      : null;
  } catch {
    // Why silent: a line cut by a crash is not JSON; the excerpt leaves it out.
    return null;
  }
}

const lineOf = (record: LogRecord) =>
  `${record.t} ${record.level.toUpperCase()} ${toConsoleText({ ...record, fields: record.fields ?? {} }).split('\n')[0]}`;

const isProblem = (record: LogRecord) => record.level === 'warn' || record.level === 'error';

export function logExcerpt(lines: string[], now: Date): string {
  const records = lines.map(parsed).filter((r): r is LogRecord => r !== null);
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
