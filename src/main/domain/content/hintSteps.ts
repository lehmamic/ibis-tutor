export const MAX_HINT_STEPS = 4;
const STEP_CHARS = 200;

export type Hint = string | string[];

export function hintSteps(hint: Hint | undefined): string[] {
  return (Array.isArray(hint) ? hint : [hint]).filter((step): step is string => typeof step === 'string' && !!step);
}

export function cleanHint(raw: unknown): Hint {
  if (!Array.isArray(raw)) return String(raw ?? '').slice(0, STEP_CHARS);
  const steps = raw
    .filter((step): step is string => typeof step === 'string')
    .map((step) => step.trim().slice(0, STEP_CHARS))
    .filter(Boolean)
    .slice(0, MAX_HINT_STEPS);
  return steps.length > 1 ? steps : (steps[0] ?? '');
}
