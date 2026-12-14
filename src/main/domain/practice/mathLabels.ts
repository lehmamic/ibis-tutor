import type { Diagnosis, MathLabel } from './types.ts';

const DIAGNOSIS_CHARS = 200;

export const MATH_LABELS: Readonly<Record<MathLabel, string | null>> = {
  placeValue: 'Stellenwert',
  regrouping: 'Übertrag',
  counting: 'Zählfehler',
  operation: 'falsche Rechenart',
  unequalParts: 'ungleiche Bruchteile',
  units: 'Einheiten',
  division: 'Division verwechselt',
  wordProblem: 'Text falsch verstanden',
  facts: 'Einmaleins',
  rounding: 'Runden',
  misread: 'Aufgabe falsch gelesen',
  // Why null: an unlisted mistake keeps the tag the app already found.
  other: null,
};

export const LABEL_IDS = Object.keys(MATH_LABELS) as [MathLabel, ...MathLabel[]];

export const labelText = (label: MathLabel): string | undefined => MATH_LABELS[label] ?? undefined;

const clipped = (x: unknown): string => (typeof x === 'string' ? x.trim().slice(0, DIAGNOSIS_CHARS) : '');

export function cleanDiagnosis(x: unknown): Diagnosis | null {
  const raw = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
  const label = LABEL_IDS.find((id) => id === raw.label);
  const step = clipped(raw.step);
  if (!label || !step) return null;
  const correction = clipped(raw.correction);
  return { label, step, ...(correction ? { correction } : {}) };
}
