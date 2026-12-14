import type { Task, Word } from '../../domain/content/types.ts';
import type { LearningItem } from '../../domain/methods/types.ts';

export type LearningContent = { tasks: readonly Readonly<Task>[]; words: readonly Readonly<Word>[] };

// Why 1: a word has no level of its own; the easiest level lets it stand next to easy tasks.
const WORD_LEVEL = 1;

export const taskItem = (t: Readonly<Task>): LearningItem => ({
  id: t.id,
  kind: 'task',
  level: t.level,
  topicId: t.topicId,
});

export const wordItem = (w: Readonly<Word>): LearningItem => ({
  id: w.id,
  kind: 'word',
  level: WORD_LEVEL,
  topicId: w.topicId,
});

export const learningItems = ({ tasks, words }: LearningContent): LearningItem[] => [
  ...words.map(wordItem),
  ...tasks.map(taskItem),
];
