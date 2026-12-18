import { heardWordTask, withRules, wordTask } from '../../domain/content/pick.ts';
import type { Task, Word } from '../../domain/content/types.ts';
import { spokenSide } from '../../domain/languages/spokenSide.ts';
import { type Direction, DIRECTIONS, type LanguageProfile } from '../../domain/languages/types.ts';
import { directionItemId } from '../../domain/methods/direction.ts';
import type { LearningItem } from '../../domain/methods/types.ts';

export type LearningSubject = { id: string; languages?: readonly LanguageProfile[]; listening?: boolean };

export type LearningContent = {
  tasks: readonly Readonly<Task>[];
  words: readonly Readonly<Word>[];
  subjects: readonly LearningSubject[];
};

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

const subjectOf = (subjects: readonly LearningSubject[], id: string): LearningSubject | undefined =>
  subjects.find((s) => s.id === id);

export const languagesOf = (subjects: readonly LearningSubject[], id: string) => [
  ...(subjectOf(subjects, id)?.languages ?? []),
];

// Why the scope may only take away: the parents decide for the subject, an exam only says whether hearing is asked.
export const listeningIn = (
  subjects: readonly LearningSubject[],
  scope: { listening?: boolean } | undefined,
): readonly LearningSubject[] =>
  scope?.listening === false ? subjects.map((s) => ({ ...s, listening: false })) : subjects;

export type HeardItem = { word: Readonly<Word>; direction: Direction; item: LearningItem };

// Why one direction after the other: the same word in two directions right after each other gives its answer away.
export const heardItems = ({ words, subjects }: Omit<LearningContent, 'tasks'>): HeardItem[] =>
  DIRECTIONS.flatMap((direction) =>
    words
      .filter((w) => {
        const subject = subjectOf(subjects, w.subject);
        return !!subject?.listening && !!spokenSide(w, subject.languages);
      })
      .map((word) => ({
        word,
        direction,
        item: { ...wordItem(word), id: directionItemId(word.id, direction), heardWordId: word.id },
      })),
  );

export const audibleTasks = <T extends Pick<Task, 'subject' | 'listen'>>(
  tasks: readonly T[],
  subjects: readonly LearningSubject[],
): T[] => tasks.filter((t) => !t.listen || !!subjectOf(subjects, t.subject)?.listening);

export const learningItems = (content: LearningContent): LearningItem[] => [
  ...content.words.map(wordItem),
  ...heardItems(content).map((h) => h.item),
  ...audibleTasks(content.tasks, content.subjects).map(taskItem),
];

export const allDirections = (content: LearningContent): LearningContent => ({
  ...content,
  subjects: content.subjects.map((s) => ({ ...s, listening: true })),
});

export const taskToShow = (task: Readonly<Task>, subjects: readonly LearningSubject[]): Task =>
  withRules({ ...task }, languagesOf(subjects, task.subject));

export const wordToShow = (
  word: Readonly<Word>,
  direction: Direction | undefined,
  content: Omit<LearningContent, 'tasks'>,
): Task | null => {
  const languages = languagesOf(content.subjects, word.subject);
  return direction ? heardWordTask(word, direction, languages, content.words) : wordTask(word, languages);
};
