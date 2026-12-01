// settings.ts – Settings of the whole app, in settings.json in the data folder.
//
//   { "mode": "kids", "model": "sonnet" }
//
// mode:  "kids" (a parents' profile with a password) or "adults" (no password, everyone may do everything).
//        Missing means: the very first start, the app asks.
// model: the Claude model for everything Claude does (Ibis, reading material, checking worksheets).
// theme: "system" (like the computer), "light" or "dark".
// weekStart: the first day of the week in calendars (0 = Sunday, 1 = Monday … 6 = Saturday). Missing means Monday.
//
// The settings are kept in memory too, because the parents' lock asks for the mode on every message.

import path from "node:path";
import { HOME, readJson, writeJson } from "./storage.ts";
import { DEFAULT_MODEL, DEFAULT_WEEK_START, type AppMode, type AppSettings, type AppTheme, type WeekStart } from "../shared/types.ts";

const FILE = () => path.join(HOME, "settings.json");
let current: AppSettings = {};

// Claude Code takes aliases ("sonnet") or full names ("claude-sonnet-5-5"): letters, digits, dots, dashes, brackets.
export const validWeekStart = (d: unknown): d is WeekStart => Number.isInteger(d) && (d as number) >= 0 && (d as number) <= 6;
export const validModel = (m: unknown): m is string => typeof m === "string" && /^[a-z0-9][a-z0-9.\-[\]]{0,59}$/i.test(m);

// Unknown or broken values are left out, so a broken file never stops the app.
export function cleanSettings(raw: unknown): AppSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const out: AppSettings = {};
  if (r.mode === "kids" || r.mode === "adults") out.mode = r.mode;
  if (validModel(r.model)) out.model = r.model;
  if (r.theme === "system" || r.theme === "light" || r.theme === "dark") out.theme = r.theme;
  if (validWeekStart(r.weekStart)) out.weekStart = r.weekStart;
  return out;
}

export async function loadSettings(): Promise<AppSettings> {
  current = cleanSettings(await readJson(FILE(), null));
  return current;
}

export const getSettings = (): AppSettings => current;
export const mode = (): AppMode | null => current.mode ?? null;
export const isAdults = (): boolean => current.mode === "adults";
export const theme = (): AppTheme => current.theme ?? "system";
export const weekStart = (): WeekStart => current.weekStart ?? DEFAULT_WEEK_START;

// The model for every Claude call. IBIS_TUTOR_MODEL (for trying things out) wins.
export const claudeModel = (): string => process.env.IBIS_TUTOR_MODEL || current.model || DEFAULT_MODEL;

export async function saveSettings(change: AppSettings): Promise<AppSettings> {
  // Read the file again first: it may hold fields a newer version wrote; we keep them.
  const raw = await readJson<Record<string, unknown>>(FILE(), {});
  const next = { ...(raw && typeof raw === "object" ? raw : {}), ...cleanSettings(change) };
  await writeJson(FILE(), next);
  current = cleanSettings(next);
  return current;
}
