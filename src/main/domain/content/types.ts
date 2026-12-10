// types.ts – The saved shape of words and exercises (words.json, tasks.json).
import type { SubjectId } from '../kids/types.ts';

export type Word = {
  id: string;
  subject: SubjectId;
  question: string;
  answer: string;
  source?: string;
  topic?: string;
  jobId?: string;
  materialId?: string;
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
  topicId?: string;
};
