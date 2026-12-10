export function subjectLevelAfter(current: number, wanted: number): number {
  if (!Number.isFinite(wanted)) return current;
  return Math.min(5, Math.max(1, current - 1, Math.min(current + 1, Math.round(wanted))));
}

export const STARS_PER_LEVEL = 400;

export const levelFromStars = (stars: number): { level: number; rest: number } => ({
  level: Math.floor((stars || 0) / STARS_PER_LEVEL) + 1,
  rest: (stars || 0) % STARS_PER_LEVEL,
});
