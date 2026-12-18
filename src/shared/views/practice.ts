import type { Graphic, QuestionPart } from './content.ts';
import type { LanguageTag, ListenView } from './languages.ts';
import type { KidScene } from './representations.ts';

export type DiffPart = { text: string; mark?: true };
export type TextDiff = { given: DiffPart[]; expected: DiffPart[] };

export type PracticeTaskView = {
  taskId: string;
  topic: string;
  level: number;
  kind: 'choice' | 'word' | 'number' | 'representation';
  question: QuestionPart[];
  choices?: string[];
  answerLang?: LanguageTag;
  listen?: ListenView;
  graphic?: Graphic;
  representation?: KidScene;
  original?: true;
  wrongFields?: string[];
  hints?: string[];
  attempts: number;
  state: 'ask' | 'retry' | 'right' | 'shown';
  appHint?: string;
  stars?: number;
  note?: string;
  diff?: TextDiff;
  // Why: set only once the task is over, so the window never holds the solution of an open task.
  solution?: string;
  explain?: string;
  schoolWay?: string;
};

export type PracticeView = {
  subjectId: string;
  mode: 'mixed' | 'flashcards';
  index: number;
  total: number;
  results: boolean[];
  stars: number;
  task?: PracticeTaskView;
  hasNext: boolean;
  complete: boolean;
};

export type PracticeAnswerView = { view: PracticeView; hint?: string };

export type RewardKind = 'firstTry' | 'secondTry' | 'boxUp' | 'secure' | 'topic' | 'block' | 'step';
export type RewardPartView = { kind: RewardKind; count: number; stars: number };

export type PracticeEndView = { right: number; total: number; stars: number; reward: RewardPartView[] };
