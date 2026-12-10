// settings.ts – Settings of the whole app, in settings.json in the data folder.
//
//   { "mode": "kids", "model": "sonnet" }
//
// mode:  "kids" (a parents' profile with a password) or "adults" (no password, everyone may do everything).
//        Missing means: the very first start, the app asks.
// model: the Claude model for everything Claude does (Ibis, reading material, checking worksheets).
// theme: "system" (like the computer), "light" or "dark".
// weekStart: the first day of the week in calendars (0 = Sunday, 1 = Monday … 6 = Saturday). Missing means Monday.
// updates: { auto, channel, lastCheck } for updating the app (see updates.ts).
// adultProfile: the profile adults learn with (see adultProfile.ts).
//
// The settings are kept in memory too, because the parents' lock asks for the mode on every message.

import path from 'node:path';

import {
  type AppMode,
  type AppTheme,
  DEFAULT_MODEL,
  DEFAULT_WEEK_START,
  type WeekStart,
} from '../../../shared/contracts/settings.ts';
import { type AppSettings, type UpdateSettings } from '../../application/abstractions/ISettings.ts';
import { HOME, readJson, writeJson } from '../persistence/storage.ts';

const FILE = () => path.join(HOME, 'settings.json');
let current: AppSettings = {};

// Claude Code takes aliases ("sonnet") or full names ("claude-sonnet-5-5"): letters, digits, dots, dashes, brackets.
export const validWeekStart = (d: unknown): d is WeekStart =>
  Number.isInteger(d) && (d as number) >= 0 && (d as number) <= 6;
export const validModel = (m: unknown): m is string =>
  typeof m === 'string' && /^[a-z0-9][a-z0-9.\-[\]]{0,59}$/i.test(m);

// Unknown or broken values are left out, so a broken file never stops the app.
export function cleanSettings(raw: unknown): AppSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const out: AppSettings = {};
  if (r.mode === 'kids' || r.mode === 'adults') out.mode = r.mode;
  if (validModel(r.model)) out.model = r.model;
  if (r.theme === 'system' || r.theme === 'light' || r.theme === 'dark') out.theme = r.theme;
  if (validWeekStart(r.weekStart)) out.weekStart = r.weekStart;
  if (typeof r.adultProfile === 'string' && /^[a-z0-9-]{1,40}$/.test(r.adultProfile)) out.adultProfile = r.adultProfile;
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

// The model for every Claude call. IBIS_TUTOR_MODEL (for trying things out) wins.
export const claudeModel = (): string => process.env.IBIS_TUTOR_MODEL || current.model || DEFAULT_MODEL;

// Saves run one after the other: two at the same time (e.g. the update check and a theme change) would
// both read the old file, and the second write would drop the first change.
let queue: Promise<unknown> = Promise.resolve();
export function saveSettings(change: AppSettings): Promise<AppSettings> {
  const run = queue.then(async () => {
    // Read the file again first: it may hold fields a newer version wrote; we keep them.
    const raw = await readJson<Record<string, unknown>>(FILE(), {});
    const old: Record<string, unknown> = raw && typeof raw === 'object' ? raw : {};
    const clean = cleanSettings(change);
    const next: Record<string, unknown> = { ...old, ...clean };
    // «updates» is merged one level deeper, so its fields from a newer version stay too.
    if (clean.updates && old.updates && typeof old.updates === 'object' && !Array.isArray(old.updates))
      next.updates = { ...old.updates, ...clean.updates };
    await writeJson(FILE(), next);
    current = cleanSettings(next);
    return current;
  });
  queue = run.catch(() => {});
  return run;
}
