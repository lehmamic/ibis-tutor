// types.ts – What a running practice is made of: the tasks it shows, the tries on each, and the session it becomes.
// The shapes match the files (tasks.json, sessions/, tutor/current.json), so a saved practice reads back as it was.

export type QuestionPart = string | { big: string; lang?: string };

// A task on the screen: an approved task, a flashcard (wordId) or a variant Ibis made of a task.
export type PracticeTask = {
  id: string;
  subject: string;
  topic: string;
  level: number;
  kind: 'choice' | 'word' | 'number';
  question: QuestionPart[];
  choices?: string[];
  solutions: string[];
  explain: string;
  hint: string;
  graphic?: { type: 'svg'; svg: string; alt: string };
  wordId?: string;
  topicId?: string;
};

export type CheckResult = { ok: boolean; tag?: string; hint?: string };
export type Attempt = CheckResult & { answer: string };

// One task as it was shown: shownId names it for Ibis ("s3"), variantOf is the approved task a variant was made of.
export type Run = { shownId: string; task: PracticeTask; variantOf?: string; attempts: Attempt[]; revealed: boolean };

// alone: the Practice page (mixed exercises or flashcards). ibis: Ibis leads (learn, or a practice test).
export type PracticeKind = 'alone' | 'ibis';
export type PracticeMode = 'mixed' | 'flashcards' | 'learn' | 'test';

// What a practice is about. The scope is the live topic ids ([]: the whole subject).
export type PracticeInfo = {
  kind: PracticeKind;
  mode: PracticeMode;
  subjectId: string | null;
  stepId?: string;
  goalId?: string;
  topicIds: string[];
  startedAt: string;
};

export type SessionTask = {
  topic: string;
  level: number;
  correct: boolean;
  attempts: number;
  tag?: string;
  wordId?: string;
  taskId?: string;
};

// The saved session (sessions/<time>.json).
export type PracticeSession = {
  subject: string;
  mode: 'mixed' | 'flashcards' | 'practiceTest' | 'tutor';
  date: string;
  total: number;
  correct: number;
  stars: number;
  tasks: SessionTask[];
  summary?: string;
  goalId?: string;
  stepId?: string;
  topicId?: string;
};

// What one answer did, for the screen and for Ibis.
export type AnswerOutcome = {
  shownId: string;
  // false: nothing was counted (no task open, the task is over, or an empty answer).
  counted: boolean;
  ok: boolean;
  tag?: string;
  hint?: string;
  attempt: number;
  tries: number;
  over: boolean;
  // Only alone, in mixed: the level went up or down after this task.
  levelChange?: 'up' | 'down';
};

// The state on disk (tutor/alone.json, tutor/current.json). Older files of a practice with Ibis have only
// finished and current (and topicId instead of topicIds): they read back too.
export type PracticeState = {
  kind?: PracticeKind;
  mode?: PracticeMode;
  subjectId: string | null;
  stepId?: string;
  goalId?: string;
  topicIds?: string[];
  topicId?: string;
  startedAt: string;
  finished: Run[];
  current: Run | null;
  queue?: PracticeTask[];
  shown?: number;
  level?: number;
  startLevel?: number;
  repeated?: string[];
  [extra: string]: unknown;
};
