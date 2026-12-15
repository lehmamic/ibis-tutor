import type { SelfRatingLevel } from './types.ts';

// Why at least 5: fewer answers say more about the day than about the topic.
export const MIN_ANSWERS = 5;

type Share = { below?: number; from?: number };

// Why these shares: «kann ich» must hold most answers, «neu» must not be already right almost always.
const DIVERGES: Readonly<Record<SelfRatingLevel, Share>> = {
  known: { below: 0.7 },
  new: { from: 0.8 },
  unsure: { below: 0.5, from: 0.9 },
};

export function selfRatingFits(level: SelfRatingLevel, recent: { right: number; total: number }): boolean | undefined {
  if (recent.total < MIN_ANSWERS) return undefined;
  const share = recent.right / recent.total;
  const { below, from } = DIVERGES[level];
  return !((below !== undefined && share < below) || (from !== undefined && share >= from));
}
