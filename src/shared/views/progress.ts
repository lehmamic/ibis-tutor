// progress.ts – What the pages show of the progress: the kid's level from its stars, and the stumbling blocks.

import type { Session } from './kids.ts';

// Every 400 stars = one level up (the rules for stars, the level of a subject and the flashcard boxes live in
// src/main/domain: practice and progress).
export const levelFromStars = (stars: number): { level: number; rest: number } => ({
  level: Math.floor((stars || 0) / 400) + 1,
  rest: (stars || 0) % 400,
});

// Stumbling blocks: the most common kinds of mistakes in the recent sessions.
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
