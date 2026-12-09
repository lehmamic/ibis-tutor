// profileRules.ts – The parents' limit of learning time per day: 10 to 120 minutes.
export const clampMinutes = (minutes: number): number => Math.min(120, Math.max(10, minutes));
