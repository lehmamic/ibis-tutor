import type { ItemState, ItemStates, LearningItem, MethodSummary, RoundPick } from './types.ts';

// Why boxes optional: only a method with boxes counts its practised items per box, index 0 is the first box.
export type BoxSummary = MethodSummary & { boxes?: number[] };

export interface LearningMethod {
  readonly id: string;
  readonly name: string;
  next(items: readonly LearningItem[], states: ItemStates, ask: { today: string; count: number }): RoundPick[];
  afterAnswer(state: ItemState | undefined, answer: { correct: boolean; today: string }): ItemState;
  summary(items: readonly LearningItem[], states: ItemStates, today: string): BoxSummary;
}
