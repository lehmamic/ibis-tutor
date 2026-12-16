import path from 'node:path';

import {
  type AppMode,
  type AppTheme,
  DEFAULT_MODEL,
  DEFAULT_WEEK_START,
  type WeekStart,
} from '../../../shared/contracts/settings.ts';
import {
  type AppSettings,
  type SettingsChange,
  type UpdateSettings,
} from '../../application/abstractions/ISettings.ts';
import type { LessonApproval } from '../../domain/lessons/approval.ts';
import { type AmountChanges, cleanAmounts, withEdits } from '../../domain/practice/amounts.ts';
import { HOME, readJson, writeJson } from '../persistence/storage.ts';

const FILE = () => path.join(HOME, 'settings.json');
// Why in memory: the parents' lock asks for the mode on every message.
let current: AppSettings = {};

export const validWeekStart = (d: unknown): d is WeekStart =>
  Number.isInteger(d) && (d as number) >= 0 && (d as number) <= 6;
// Why these characters: Claude Code takes aliases ("sonnet") or full names ("claude-sonnet-5-5"), also with brackets.
export const validModel = (m: unknown): m is string =>
  typeof m === 'string' && /^[a-z0-9][a-z0-9.\-[\]]{0,59}$/i.test(m);

// Why values are dropped, not rejected: a broken file must never stop the app.
export function cleanSettings(raw: unknown): AppSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const out: AppSettings = {};
  if (r.mode === 'kids' || r.mode === 'adults') out.mode = r.mode;
  if (validModel(r.model)) out.model = r.model;
  if (r.theme === 'system' || r.theme === 'light' || r.theme === 'dark') out.theme = r.theme;
  if (validWeekStart(r.weekStart)) out.weekStart = r.weekStart;
  if (typeof r.sourceSearch === 'boolean') out.sourceSearch = r.sourceSearch;
  if (r.lessonApproval === 'review' || r.lessonApproval === 'direct') out.lessonApproval = r.lessonApproval;
  if (typeof r.rewards === 'boolean') out.rewards = r.rewards;
  if (typeof r.adultProfile === 'string' && /^[a-z0-9-]{1,40}$/.test(r.adultProfile)) out.adultProfile = r.adultProfile;
  if (r.amounts && typeof r.amounts === 'object') out.amounts = cleanAmounts(r.amounts);
  if (r.updates && typeof r.updates === 'object' && !Array.isArray(r.updates))
    out.updates = cleanUpdates(r.updates as Record<string, unknown>);
  return out;
}

function cleanUpdates(u: Record<string, unknown>): UpdateSettings {
  const out: UpdateSettings = {};
  if (typeof u.auto === 'boolean') out.auto = u.auto;
  if (u.channel === 'stable' || u.channel === 'prerelease') out.channel = u.channel;
  if (typeof u.lastCheck === 'string' && !Number.isNaN(Date.parse(u.lastCheck))) out.lastCheck = u.lastCheck;
  return out;
}

export async function loadSettings(): Promise<AppSettings> {
  current = cleanSettings(await readJson(FILE(), null));
  return current;
}

export const getSettings = (): AppSettings => current;
export const mode = (): AppMode | null => current.mode ?? null;
export const isAdults = (): boolean => current.mode === 'adults';
export const theme = (): AppTheme => current.theme ?? 'system';
export const weekStart = (): WeekStart => current.weekStart ?? DEFAULT_WEEK_START;
export const sourceSearch = (): boolean => current.sourceSearch ?? true;
export const lessonApproval = (): LessonApproval => current.lessonApproval ?? 'review';
export const rewards = (): boolean => current.rewards ?? true;
export const amounts = (): AmountChanges => current.amounts ?? {};

export const claudeModel = (): string => process.env.IBIS_TUTOR_MODEL || current.model || DEFAULT_MODEL;

// Why a queue: two saves at once (e.g. the update check and a theme change) would both read the old file,
// and the second write would drop the first change.
let queue: Promise<unknown> = Promise.resolve();
export function saveSettings(change: SettingsChange): Promise<AppSettings> {
  const run = queue.then(async () => {
    // Why read the file again: it may hold fields a newer version wrote, and those must stay.
    const raw = await readJson<Record<string, unknown>>(FILE(), {});
    const old: Record<string, unknown> = raw && typeof raw === 'object' ? raw : {};
    const { amounts: amountEdits, ...rest } = change;
    const clean = cleanSettings(rest);
    const next: Record<string, unknown> = { ...old, ...clean };
    // Why one level deeper: the fields a newer version wrote into «updates» must stay too.
    if (clean.updates && old.updates && typeof old.updates === 'object' && !Array.isArray(old.updates))
      next.updates = { ...old.updates, ...clean.updates };
    // Why the edits are merged here: two quick saves of different amounts must both stay.
    if (amountEdits) next.amounts = withEdits(old.amounts, amountEdits);
    await writeJson(FILE(), next);
    current = cleanSettings(next);
    return current;
  });
  // Why silent: the caller gets `run` and handles its error; the queue only must not stop.
  queue = run.catch(() => {});
  return run;
}
