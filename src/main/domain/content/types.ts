import type { SubjectId } from '../kids/types.ts';
import type { FormKind } from '../practice/types.ts';

export type Word = {
  id: string;
  subject: SubjectId;
  question: string;
  answer: string;
  source?: string;
  topic?: string;
  jobId?: string;
  materialId?: string;
  file?: string;
  topicId?: string;
};

export type QuestionPart = string | { big: string; lang?: string };

export type Graphic = { type: 'svg'; svg: string; alt: string };

export type Task = {
  id: string;
  subject: SubjectId;
  topic: string;
  level: number;
  kind: 'choice' | 'word' | 'number';
  question: QuestionPart[];
  choices?: string[];
  solutions: string[];
  explain: string;
  hint: string;
  graphic?: Graphic;
  wordId?: string;
  source?: string;
  jobId?: string;
  materialId?: string;
  file?: string;
  topicId?: string;
  strict?: FormKind[];
};

export type ContentPlace = { subjectId: string; topicId?: string };

export type ContentFiles = { words: Word[]; tasks: Task[] };

export type ContentRetag = { topics?: string[]; material?: string };
