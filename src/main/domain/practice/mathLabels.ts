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

const KID_LABELS: Readonly<Record<MathLabel, string | null>> = {
  placeValue: 'Ziffer oder Komma an der falschen Stelle',
  regrouping: 'Übertrag vergessen oder verwechselt',
  counting: 'Beim Zählen verrutscht',
  operation: 'Mit der falschen Rechenart gerechnet',
  unequalParts: 'Die Teile sind nicht gleich gross',
  units: 'Einheiten verwechselt',
  division: 'Beim Teilen etwas verwechselt',
  wordProblem: 'Die Geschichte anders verstanden',
  facts: 'Einmaleins-Ergebnis verwechselt',
  rounding: 'Beim Runden verrutscht',
  misread: 'Die Aufgabe anders gelesen',
  other: null,
};

export const KID_TEXT_CHARS = 60;

// Why a fallback: older sheets and other agents give no text for the kid.
export const kidDiagnosis = ({ label, kidText }: Pick<Diagnosis, 'label' | 'kidText'>): string | undefined =>
  kidText ?? KID_LABELS[label] ?? undefined;

export const LABEL_IDS = Object.keys(MATH_LABELS) as [MathLabel, ...MathLabel[]];

export const labelText = (label: MathLabel): string | undefined => MATH_LABELS[label] ?? undefined;

const clipped = (x: unknown, length = DIAGNOSIS_CHARS): string =>
  typeof x === 'string' ? x.trim().slice(0, length) : '';

export function cleanDiagnosis(x: unknown): Diagnosis | null {
  const raw = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
  const label = LABEL_IDS.find((id) => id === raw.label);
  const step = clipped(raw.step);
  if (!label || !step) return null;
  const correction = clipped(raw.correction);
  const kidText = clipped(raw.kidText, KID_TEXT_CHARS);
  return { label, step, ...(correction ? { correction } : {}), ...(kidText ? { kidText } : {}) };
}
