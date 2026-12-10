import type { LogEntryView, LogFilter, LogGroupView, LogPage, LogPageRequest } from '../../../shared/views/log.ts';
import type { StoredLogEntry } from '../abstractions/ILogFiles.ts';

export const GROUP_FIELDS = ['correlationId', 'jobId', 'sessionId'] as const;
export const DEFAULT_PAGE_SIZE = 300;

export function groupOf(entry: StoredLogEntry): string | undefined {
  for (const name of GROUP_FIELDS) {
    const value = entry.fields[name];
    if (typeof value === 'string' && value) return value;
  }
  return undefined;
}

function durationOf(entry: StoredLogEntry): number | undefined {
  const value = entry.fields.durationMs;
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

export function toView(entry: StoredLogEntry): LogEntryView {
  const view: LogEntryView = { ...entry };
  const durationMs = durationOf(entry);
  if (durationMs !== undefined) view.durationMs = durationMs;
  const group = groupOf(entry);
  if (group) view.group = group;
  return view;
}

const searchText = (entry: LogEntryView) =>
  [
    entry.event,
    entry.area,
    ...Object.entries(entry.fields).flatMap(([name, value]) => [name, String(value)]),
    entry.error?.name,
    entry.error?.message,
    entry.error?.code,
  ]
    .filter((part) => part !== undefined)
    .join('\n')
    .toLowerCase();

export function matches(entry: LogEntryView, filter: LogFilter): boolean {
  if (filter.levels?.length && !filter.levels.includes(entry.level)) return false;
  if (filter.areas?.length && !filter.areas.includes(entry.area)) return false;
  if (filter.group && entry.group !== filter.group) return false;
  const at = Date.parse(entry.t);
  if (filter.since && at < Date.parse(filter.since)) return false;
  if (filter.until && at > Date.parse(filter.until)) return false;
  const text = filter.text?.trim().toLowerCase();
  return !text || searchText(entry).includes(text);
}

function keyParts(key: string): [string, number] {
  const at = key.lastIndexOf('#');
  return [key.slice(0, at), Number(key.slice(at + 1))];
}

export function compareKeys(a: string, b: string): number {
  const [timeA, nA] = keyParts(a);
  const [timeB, nB] = keyParts(b);
  const byTime = Date.parse(timeA) - Date.parse(timeB);
  return byTime !== 0 ? byTime : nA - nB;
}

export function groupSummary(id: string, entries: LogEntryView[]): LogGroupView | undefined {
  const members = entries.filter((entry) => entry.group === id);
  if (!members.length) return undefined;
  const times = members.map((entry) => Date.parse(entry.t));
  const first = Math.min(...times);
  const last = Math.max(...times);
  const longest = Math.max(0, ...members.map((entry) => entry.durationMs ?? 0));
  return {
    id,
    count: members.length,
    firstT: new Date(first).toISOString(),
    lastT: new Date(last).toISOString(),
    durationMs: Math.max(last - first, longest),
  };
}

export function readPage(stored: StoredLogEntry[], request: LogPageRequest): LogPage {
  const all = stored.map(toView);
  const limit = request.limit ?? DEFAULT_PAGE_SIZE;
  const newestFirst = all.filter((entry) => matches(entry, request)).reverse();
  const { after, before } = request;
  const window = after
    ? newestFirst.filter((entry) => compareKeys(entry.key, after) > 0)
    : before
      ? newestFirst.filter((entry) => compareKeys(entry.key, before) < 0)
      : newestFirst;
  const page: LogPage = {
    entries: window.slice(0, limit),
    total: newestFirst.length,
    hasMore: window.length > limit,
    areas: [...new Set(all.map((entry) => entry.area))].sort(),
  };
  const group = request.group ? groupSummary(request.group, all) : undefined;
  if (group) page.group = group;
  return page;
}
