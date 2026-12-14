import type { ItemState } from './types.ts';

export const FIRST_BOX = 1;

// Why once a day from the second compartment on: three right answers in a row within one practice show that the answer
// is still in mind (retrieval strength), right answers on different days show that it stays (storage strength).
export const countsForStreak = (state: Pick<ItemState, 'box' | 'counted'>, today: string): boolean =>
  state.box === FIRST_BOX || state.counted !== today;
