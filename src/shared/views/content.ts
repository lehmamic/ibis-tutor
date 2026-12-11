import type { SubjectId } from './kids.ts';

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

export type FormKind = 'capital' | 'ligature' | 'punctuation' | 'spacing';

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
  // Why: only shown, never used to find the material; materialId does that.
  source?: string;
  jobId?: string;
  materialId?: string;
  file?: string;
  topicId?: string;
  strict?: FormKind[];
};
