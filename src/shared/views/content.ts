import type { SubjectId } from './kids.ts';
import type { Direction, LanguageRules, LanguageTag, Listen } from './languages.ts';
import type { Representation } from './representations.ts';

export type Word = {
  id: string;
  subject: SubjectId;
  question: string;
  answer: string;
  questionLang?: LanguageTag;
  answerLang?: LanguageTag;
  source?: string;
  topic?: string;
  jobId?: string;
  materialId?: string;
  file?: string;
  topicId?: string;
};

export type QuestionPart = string | { big: string; lang?: string };

export type Graphic = { type: 'svg'; svg: string; alt: string };

export type FormKind = 'capital' | 'ligature' | 'punctuation' | 'spacing' | 'accent' | 'letters';

export type CheckWay = 'substitute' | 'reverse' | 'secondWay';

export type TaskCheck = { way: CheckWay; result: string; script?: true };

export type Reading = 'clear' | 'inferred' | 'unsure';

export type Task = {
  id: string;
  subject: SubjectId;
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
  graphic?: Graphic;
  representation?: Representation;
  original?: string;
  wordId?: string;
  // Why: only shown, never used to find the material; materialId does that.
  source?: string;
  jobId?: string;
  materialId?: string;
  file?: string;
  topicId?: string;
  strict?: FormKind[];
  reading?: Reading;
  readingNote?: string;
  check?: TaskCheck;
};
