// level.ts – The level of a subject (1–5) after a practice: it moves at most one step at a time.
export function subjectLevelAfter(current: number, wanted: number): number {
  if (!Number.isFinite(wanted)) return current;
  return Math.min(5, Math.max(1, current - 1, Math.min(current + 1, Math.round(wanted))));
}
