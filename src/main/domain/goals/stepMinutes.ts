export const STEP_MINUTES = { min: 5, max: 60 } as const;
export const DEFAULT_STEP_MINUTES = 15;

export const clampStepMinutes = (minutes: unknown): number =>
  Math.min(STEP_MINUTES.max, Math.max(STEP_MINUTES.min, Math.round(Number(minutes)) || DEFAULT_STEP_MINUTES));
