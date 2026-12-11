import type { LogEntryView, LogLevelView } from '../../../shared/views/log.ts';

export const LOG_LEVELS: LogLevelView[] = ['debug', 'info', 'warn', 'error'];
export const PROBLEM_LEVELS: LogLevelView[] = ['warn', 'error'];

export const TIME_RANGES = [
  { value: 'all', label: 'Alles', ms: 0 },
  { value: '15m', label: 'Letzte 15 Minuten', ms: 15 * 60_000 },
  { value: '1h', label: 'Letzte Stunde', ms: 60 * 60_000 },
  { value: '24h', label: 'Letzte 24 Stunden', ms: 24 * 60 * 60_000 },
  { value: '7d', label: 'Letzte 7 Tage', ms: 7 * 24 * 60 * 60_000 },
] as const;
export type TimeRange = (typeof TIME_RANGES)[number]['value'];

export function sinceOf(range: TimeRange, now: number): string | undefined {
  const ms = TIME_RANGES.find((r) => r.value === range)?.ms ?? 0;
  return ms ? new Date(now - ms).toISOString() : undefined;
}

export const onlyProblems = (levels: LogLevelView[]) =>
  levels.length === PROBLEM_LEVELS.length && PROBLEM_LEVELS.every((level) => levels.includes(level));

const two = (n: number) => String(n).padStart(2, '0');

export function timeText(t: string): string {
  const d = new Date(t);
  const ms = String(d.getMilliseconds()).padStart(3, '0');
  return `${two(d.getDate())}.${two(d.getMonth() + 1)}. ${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}.${ms}`;
}

export function durationText(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`;
  const minutes = Math.floor(ms / 60_000);
  return `${minutes} min ${Math.round((ms % 60_000) / 1000)} s`;
}

const SEVERITY: Record<LogLevelView, number> = { debug: 0, info: 1, warn: 2, error: 3 };

export function reportTitle(entries: LogEntryView[]): string {
  const worst = entries.reduce<LogEntryView | null>(
    (best, entry) => (!best || SEVERITY[entry.level] > SEVERITY[best.level] ? entry : best),
    null,
  );
  return worst ? `${worst.event} (${worst.area})` : '';
}

export function asJsonLines(entries: LogEntryView[]): string {
  return [...entries]
    .reverse()
    .map(({ t, level, area, event, fields, error }) =>
      JSON.stringify({ t, level, area, event, fields, ...(error ? { error } : {}) }),
    )
    .join('\n');
}

export type Selection = { keys: string[]; anchor: string | null };

export const NO_SELECTION: Selection = { keys: [], anchor: null };

export function select(
  selection: Selection,
  order: string[],
  key: string,
  how: { toggle: boolean; range: boolean },
): Selection {
  if (how.range && selection.anchor && order.includes(selection.anchor)) {
    const [from, to] = [order.indexOf(selection.anchor), order.indexOf(key)].sort((a, b) => a - b);
    return { keys: order.slice(from, to + 1), anchor: selection.anchor };
  }
  if (how.toggle)
    return selection.keys.includes(key)
      ? { keys: selection.keys.filter((k) => k !== key), anchor: key }
      : { keys: [...selection.keys, key], anchor: key };
  return { keys: [key], anchor: key };
}
