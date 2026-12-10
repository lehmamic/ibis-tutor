// clean.ts – Checks what Claude sends before it goes into the app.
//
// Claude is clever, but we never trust its answers blindly: we only keep the fields we expect,
// make every text short and throw away exercises that cannot work (e.g. the right answer is missing).

import type { Task } from '../../domain/content/types.ts';
import { cleanTask } from '../../domain/content/variant.ts';
import type { MaterialResult } from '../../domain/material/types.ts';

// Only keep the fields we expect, and make every text short. Never trust data blindly.
// pages: how many files Claude read for it (one material can have many pages): each page may bring its words and tasks.
export function clean(d: Record<string, unknown>, pages = 1): MaterialResult {
  const n = Math.max(1, Math.floor(pages));
  const str = (s: unknown, n: number) => String(s || '').slice(0, n);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- untrusted items from Claude; every field is checked below
  const list = (x: unknown): any[] => (Array.isArray(x) ? x : []);
  return {
    summary: str(d.summary, 400),
    kind: d.kind === 'worksheet' ? 'worksheet' : d.kind === 'exercises' ? 'exercises' : 'textbook',
    tasks: list(d.tasks)
      .slice(0, 60 * n)
      .map(cleanTask)
      .filter((t): t is Omit<Task, 'id' | 'subject'> => t !== null),
    words: list(d.words)
      .slice(0, 200 * n)
      .map((w) => ({ question: str(w.question, 120), answer: str(w.answer, 120) }))
      .filter((w) => w.question && w.answer),
    stumblingBlocks: list(d.stumblingBlocks)
      .slice(0, 10)
      .map((s) => str(s, 160)),
    goals: list(d.goals)
      .slice(0, 10)
      .map((s) => str(s, 160)),
  };
}

export { cleanTask, makeVariant, type VariantInput } from '../../domain/content/variant.ts';
