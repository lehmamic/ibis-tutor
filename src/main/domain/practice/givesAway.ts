import { withoutAccentMarks } from './formKinds.ts';
import type { PracticeTask } from './types.ts';

// Why words and no plain search: the solution «un» must not block every sentence with «une» in it.
const wordsOf = (text: string): string =>
  ` ${withoutAccentMarks(text.toLowerCase())
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()} `;

export function givesAway(text: string, { solutions, listen }: Pick<PracticeTask, 'solutions' | 'listen'>): boolean {
  const said = wordsOf(text);
  return [...solutions, ...(listen?.lines ?? []).map((l) => l.text)]
    .map(wordsOf)
    .some((secret) => secret.trim() !== '' && said.includes(secret));
}
