import type { StepKind } from '../views/goals.ts';

// Why not test, worksheet or homework: a practice test needs Ibis or paper, a worksheet paper, homework is ticked off.
export const ALONE_KINDS: StepKind[] = ['practice', 'review', 'flashcards'];
