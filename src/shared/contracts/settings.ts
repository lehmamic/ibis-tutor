export type AppMode = 'kids' | 'adults';

export type AppTheme = 'system' | 'light' | 'dark';

export type WeekStart = 0 | 1 | 2 | 3 | 4 | 5 | 6;

// Why: Swiss calendars start on Monday.
export const DEFAULT_WEEK_START: WeekStart = 1;

export type UpdateChannel = 'stable' | 'prerelease';

export const MODEL_CHOICES: { id: string; label: string; hint: string }[] = [
  { id: 'sonnet', label: 'Sonnet', hint: 'empfohlen: schnell und gut' },
  { id: 'opus', label: 'Opus', hint: 'gründlicher, aber langsamer und teurer' },
  { id: 'haiku', label: 'Haiku', hint: 'am schnellsten, für einfache Aufgaben' },
];

export const DEFAULT_MODEL = 'sonnet';
