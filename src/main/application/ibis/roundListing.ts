import type { Direction } from '../../domain/languages/types.ts';
import type { LearningPhase } from '../../domain/methods/phase.ts';
import type { RoundReason } from '../../domain/methods/types.ts';
import type { PracticeArea } from '../../domain/practice/practiceArea.ts';
import type { PlannedRound, Round, RoundPhase } from '../methods/nextRound.ts';
import { plainText } from './library.ts';

export type ListedRoundItem = { method: string; reason: RoundReason; phase: LearningPhase; topicId?: string } & (
  | { wordId: string; german: string; direction?: Direction }
  | { taskId: string; topic: string; level: number; kind: string; question: string; listening?: true }
);

export type ListedRound = {
  chosenByApp?: PracticeArea;
  planned?: PlannedRound;
  phases: RoundPhase[];
  items: ListedRoundItem[];
};

export const roundListing = (
  round: Round,
  german: ReadonlyMap<string, string>,
  chosenByApp?: PracticeArea,
): ListedRound => ({
  ...(chosenByApp ? { chosenByApp } : {}),
  phases: round.phases,
  items: round.items.map(({ id, kind, task, method, reason, phase, topicId }) => ({
    ...(kind === 'word'
      ? {
          wordId: task.wordId ?? id,
          german: german.get(task.wordId ?? id) ?? '',
          ...(task.direction ? { direction: task.direction } : {}),
        }
      : {
          taskId: id,
          topic: task.topic,
          level: task.level,
          kind: task.kind,
          question: plainText(task.question),
          ...(task.listen ? { listening: true as const } : {}),
        }),
    method: method.name,
    reason,
    phase,
    ...(topicId ? { topicId } : {}),
  })),
});

export const germanOf = (words: readonly { id: string; question: string }[]): ReadonlyMap<string, string> =>
  new Map(words.map((w) => [w.id, w.question]));
