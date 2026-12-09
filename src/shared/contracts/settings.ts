// settings.ts – The setting values both sides agree on.

// ---------- App settings (settings.json in the data folder) ----------
// "kids": kids learn, the parents' area (a profile of its own) is locked with a password.
// "adults": everyone may do everything, without a password.
export type AppMode = "kids" | "adults";

// The colours: like the computer ("system"), always light, or always dark.
export type AppTheme = "system" | "light" | "dark";

// The first day of the week in calendars, as a day number like Date.getDay(): 0 = Sunday, 1 = Monday … 6 = Saturday.
export type WeekStart = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export const DEFAULT_WEEK_START: WeekStart = 1; // Monday, like Swiss calendars

// ---------- Updates (src/main/updates.ts) ----------
// stable: only finished versions. prerelease: also test versions (e.g. 1.2.0-beta.1).
export type UpdateChannel = "stable" | "prerelease";

// The Claude models the parents can choose from (names Claude Code understands).
export const MODEL_CHOICES: { id: string; label: string; hint: string }[] = [
  { id: "sonnet", label: "Sonnet", hint: "empfohlen: schnell und gut" },
  { id: "opus", label: "Opus", hint: "gründlicher, aber langsamer und teurer" },
  { id: "haiku", label: "Haiku", hint: "am schnellsten, für einfache Aufgaben" },
];

export const DEFAULT_MODEL = "sonnet";
