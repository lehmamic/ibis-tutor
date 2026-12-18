import type { Direction } from '../languages/types.ts';

// Why one place: the learning state of a direction is found again only when every reader builds the same key.
export const directionItemId = (wordId: string, direction: Direction | undefined): string =>
  direction ? `${wordId}~${direction}` : wordId;
