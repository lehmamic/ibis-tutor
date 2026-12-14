import type { RoundReason } from '../../domain/methods/types.ts';
import type { RoundItem } from '../methods/nextRound.ts';
import { plainText } from './library.ts';

export type ListedRoundItem = { method: string; reason: RoundReason } & (
  { wordId: string; german: string } | { taskId: string; topic: string; level: number; kind: string; question: string }
);

export const roundListing = (round: readonly RoundItem[], german: ReadonlyMap<string, string>): ListedRoundItem[] =>
  round.map(({ id, kind, task, method, reason }) => ({
    ...(kind === 'word'
      ? { wordId: id, german: german.get(id) ?? '' }
      : { taskId: id, topic: task.topic, level: task.level, kind: task.kind, question: plainText(task.question) }),
    method: method.name,
    reason,
  }));

export const germanOf = (words: readonly { id: string; question: string }[]): ReadonlyMap<string, string> =>
  new Map(words.map((w) => [w.id, w.question]));
