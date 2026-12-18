import type { SubjectId } from '../kids/types.ts';
import type { Direction, LanguageRules, LanguageTag, Listen } from '../languages/types.ts';
import type { FormKind } from '../practice/types.ts';
import type { Representation } from '../representations/types.ts';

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

export type TaskKind = 'choice' | 'word' | 'number' | 'representation';

export type CheckWay = 'substitute' | 'reverse' | 'secondWay';

export type TaskCheck = { way: CheckWay; result: string; script?: true };

export type Reading = 'clear' | 'inferred' | 'unsure';

export type Task = {
  id: string;
  subject: SubjectId;
  topic: string;
  level: number;
  kind: TaskKind;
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

export type ContentPlace = { subjectId: string; topicId?: string };

export type ContentFiles = { words: Word[]; tasks: Task[] };

export type ContentRetag = { topics?: string[]; material?: string };
