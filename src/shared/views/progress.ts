import type { Session } from './kids.ts';

const STARS_PER_LEVEL = 400;
export const levelFromStars = (stars: number): { level: number; rest: number } => ({
  level: Math.floor((stars || 0) / STARS_PER_LEVEL) + 1,
  rest: (stars || 0) % STARS_PER_LEVEL,
});

export function stumblingBlocks(sessions: Session[], subjectId: string): { tag: string; n: number }[] {
  const count: Record<string, number> = {};
  for (const s of sessions)
    if (s.subject === subjectId)
      for (const t of s.tasks || []) if (!t.correct && t.tag) count[t.tag] = (count[t.tag] || 0) + 1;
  return Object.entries(count)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([tag, n]) => ({ tag, n }));
}
