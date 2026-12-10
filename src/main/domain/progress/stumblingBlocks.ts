import type { Session } from '../kids/types.ts';

const SHOWN = 3;

export function stumblingBlocks(sessions: Session[], subjectId: string): { tag: string; n: number }[] {
  const count: Record<string, number> = {};
  for (const s of sessions)
    if (s.subject === subjectId)
      for (const t of s.tasks || []) if (!t.correct && t.tag) count[t.tag] = (count[t.tag] || 0) + 1;
  return Object.entries(count)
    .sort((a, b) => b[1] - a[1])
    .slice(0, SHOWN)
    .map(([tag, n]) => ({ tag, n }));
}
