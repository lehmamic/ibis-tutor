import type { Direction, LanguageRules, LanguageTag, Listen } from '../languages/types.ts';
import type { Representation } from '../representations/types.ts';
import type { ResolvedLimit } from '../topics/types.ts';

export type QuestionPart = string | { big: string; lang?: string };

export type PracticeTask = {
  id: string;
  subject: string;
  topic: string;
  level: number;
  kind: 'choice' | 'word' | 'number' | 'representation';
  question: QuestionPart[];
  choices?: string[];
  solutions: string[];
  answerLang?: LanguageTag;
  rules?: LanguageRules;
  listen?: Listen;
  direction?: Direction;
  explain: string;
  hint: string | string[];
  graphic?: { type: 'svg'; svg: string; alt: string };
  representation?: Representation;
  original?: string;
  wordId?: string;
  topicId?: string;
  strict?: FormKind[];
};

export type FormKind = 'capital' | 'ligature' | 'punctuation' | 'spacing' | 'accent' | 'letters';

export type DiffPart = { text: string; mark?: true };
export type TextDiff = { given: DiffPart[]; expected: DiffPart[] };

export type CheckResult = {
  ok: boolean;
  tag?: string;
  hint?: string;
  note?: string;
  diff?: TextDiff;
  fields?: string[];
};
export type MathLabel =
  | 'placeValue'
  | 'regrouping'
  | 'counting'
  | 'operation'
  | 'unequalParts'
  | 'units'
  | 'division'
  | 'wordProblem'
  | 'facts'
  | 'rounding'
  | 'misread'
  | 'other';

export type Diagnosis = { label: MathLabel; step: string; correction?: string; kidText?: string };

export type Attempt = CheckResult & { answer: string; diagnosis?: Diagnosis };

export type Run = {
  shownId: string;
  task: PracticeTask;
  variantOf?: string;
  attempts: Attempt[];
  revealed: boolean;
  seen?: boolean;
  plays?: number;
};

export type PracticeKind = 'alone' | 'ibis';
export type PracticeMode = 'mixed' | 'flashcards' | 'learn' | 'test';

export type PracticeInfo = {
  kind: PracticeKind;
  mode: PracticeMode;
  subjectId: string | null;
  stepId?: string;
  goalId?: string;
  topicIds: string[];
  limit?: ResolvedLimit;
  listening?: boolean;
  startedAt: string;
};

export type SessionTask = {
  topic: string;
  level: number;
  correct: boolean;
  attempts: number;
  tag?: string;
  wordId?: string;
  direction?: Direction;
  taskId?: string;
  diagnosis?: Diagnosis;
};

export type AdultNote = { misconception?: string; picture?: string; question?: string };

export type PracticeSession = {
  subject: string;
  mode: 'mixed' | 'flashcards' | 'practiceTest' | 'tutor';
  date: string;
  total: number;
  correct: number;
  stars: number;
  tasks: SessionTask[];
  summary?: string;
  adultNote?: AdultNote;
  goalId?: string;
  stepId?: string;
  topicId?: string;
};

export type AnswerOutcome = {
  shownId: string;
  counted: boolean;
  ok: boolean;
  tag?: string;
  hint?: string;
  note?: string;
  diff?: TextDiff;
  attempt: number;
  tries: number;
  over: boolean;
};

// Why optional fields: older files of a practice with Ibis have only finished and current (and topicId), and
// must still read back.
export type PracticeState = {
  kind?: PracticeKind;
  mode?: PracticeMode;
  subjectId: string | null;
  stepId?: string;
  goalId?: string;
  topicIds?: string[];
  limit?: unknown;
  listening?: unknown;
  topicId?: string;
  startedAt: string;
  finished: Run[];
  current: Run | null;
  held?: Run | null;
  queue?: PracticeTask[];
  shown?: number;
  repeated?: string[];
  listed?: string[];
  [extra: string]: unknown;
};
