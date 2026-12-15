import { STEP_MINUTES } from '../goals/stepMinutes.ts';

export type PracticeAmounts = { tasksPer10: number; wordsPer10: number; pagesPerSheet: number };
export type AmountName = keyof PracticeAmounts;
export type AmountChanges = Partial<PracticeAmounts>;
export type AmountEdits = { [K in AmountName]?: number | null };
export type RoundKind = 'task' | 'word' | 'mixed';

export const AMOUNT_NAMES: readonly AmountName[] = ['tasksPer10', 'wordsPer10', 'pagesPerSheet'];

const PLANNED_PER = 10;
const MINUTES_PER_TASK = 2;
const MINUTES_PER_WORD = 1;

export const SUGGESTED_AMOUNTS: Readonly<PracticeAmounts> = {
  tasksPer10: PLANNED_PER / MINUTES_PER_TASK,
  wordsPer10: PLANNED_PER / MINUTES_PER_WORD,
  pagesPerSheet: 2,
};

export const AMOUNT_BOUNDS: Readonly<Record<AmountName, { min: number; max: number }>> = {
  tasksPer10: { min: 1, max: 15 },
  wordsPer10: { min: 2, max: 30 },
  pagesPerSheet: { min: 1, max: 4 },
};

export const ROUND_ITEMS = { min: 4, max: 60 } as const;
// Why more than a round: variants and items that come back after a mistake are shown on top of the planned round.
export const SESSION_ITEMS_MAX = ROUND_ITEMS.max + ROUND_ITEMS.max / 2;

export const validAmount = (name: AmountName, value: unknown): value is number =>
  Number.isInteger(value) &&
  (value as number) >= AMOUNT_BOUNDS[name].min &&
  (value as number) <= AMOUNT_BOUNDS[name].max;

// Why only valid values stay: settings.json holds the parents' deviations, and a broken value means the suggestion.
export function cleanAmounts(raw: unknown): AmountChanges {
  const r = (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>;
  const out: AmountChanges = {};
  for (const name of AMOUNT_NAMES) if (validAmount(name, r[name])) out[name] = r[name];
  return out;
}

export function withEdits(old: unknown, edits: AmountEdits): Record<string, unknown> {
  const out = { ...(old && typeof old === 'object' && !Array.isArray(old) ? (old as Record<string, unknown>) : {}) };
  for (const name of AMOUNT_NAMES) {
    const value = edits[name];
    if (value === null) delete out[name];
    else if (validAmount(name, value)) out[name] = value;
  }
  return out;
}

export const withSuggestions = (changes: AmountChanges): PracticeAmounts => ({
  ...SUGGESTED_AMOUNTS,
  ...cleanAmounts(changes),
});

const clamp = (n: number, { min, max }: { min: number; max: number }) => Math.min(max, Math.max(min, n));

function per10(amounts: PracticeAmounts, kind: RoundKind): number {
  if (kind === 'task') return amounts.tasksPer10;
  if (kind === 'word') return amounts.wordsPer10;
  return (amounts.tasksPer10 + amounts.wordsPer10) / 2;
}

export function roundSize(amounts: PracticeAmounts, minutes: number, kind: RoundKind): number {
  const planned = Number.isFinite(minutes) && minutes > 0 ? minutes : 0;
  return clamp(Math.round((planned * per10(amounts, kind)) / PLANNED_PER), ROUND_ITEMS);
}

export function roundKindOf(items: { tasks: number; words: number }): RoundKind {
  if (items.tasks && items.words) return 'mixed';
  return items.words ? 'word' : 'task';
}

// Why a cap: a step lasts at most STEP_MINUTES.max, and its round holds at most ROUND_ITEMS.max items.
const MOST_PER10 = (ROUND_ITEMS.max * PLANNED_PER) / STEP_MINUTES.max;

// Why the inverse of roundSize: a final pass over a whole scope needs the minutes its items take by the parents' amounts.
export function minutesFor(amounts: PracticeAmounts, items: { tasks: number; words: number }): number {
  const rate = Math.min(per10(amounts, roundKindOf(items)), MOST_PER10);
  return Math.ceil(((items.tasks + items.words) * PLANNED_PER) / rate);
}
