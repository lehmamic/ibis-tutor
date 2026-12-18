import type { ItemKind } from '../topics/types.ts';

export type ItemState = {
  box: number;
  streak: number;
  last: string | null;
  counted?: string;
  missed?: true;
  session?: string;
  top?: number;
};

export type ItemStates = Record<string, ItemState>;

export type LearningItem = { id: string; kind: ItemKind; level: number; topicId?: string; heardWordId?: string };

export type RoundReason = 'never practised' | 'due' | 'again after a mistake' | 'filled up';

export type RoundPick = { id: string; reason: RoundReason };

export type MethodSummary = { total: number; practised: number; due: number; secure: number; dueSecure: number };

export type DaysBetween = (from: string, to: string) => number;

export type LearningProgress = {
  boxMoves: number;
  newlySecure: number;
  securedTopicIds: readonly string[];
  secureWords: number;
};

export const NO_PROGRESS: LearningProgress = { boxMoves: 0, newlySecure: 0, securedTopicIds: [], secureWords: 0 };
