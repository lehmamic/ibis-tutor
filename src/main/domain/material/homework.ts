import type { QuestionPart } from '../content/types.ts';
import type { HomeworkReading, Job } from './types.ts';

export const HOMEWORK_OPEN_DAYS = 14;

const MIN_NUMBERS = 2;
const ITEM_NUMBER = /^\s*(?:\d{1,2}|[a-z])[.)]\s+/i;
const NUMBER = /\d+(?:['’]\d{3})*(?:[.,]\d+)?/g;
const NUMBER_OR_WORD = new RegExp(`${NUMBER.source}|\\p{L}+`, 'gu');
const PART_END = /=|\n|;|,\s|[.!?](?=\s|$)/;

type HomeworkJob = Pick<Job, 'kind' | 'created' | 'homework'>;

export type AskedQuestion = string | readonly QuestionPart[];

export const isHomework = (job: Pick<Job, 'kind'>): boolean => job.kind === 'photo-reading';

const questionText = (question: AskedQuestion): string =>
  typeof question === 'string' ? question : question.map((p) => (typeof p === 'string' ? p : p.big)).join(' ');

const plainNumber = (n: string): string => String(Number(n.replace(/['’]/g, '').replace(',', '.')));

const numbersOf = (text: string): string[] =>
  (text.replace(ITEM_NUMBER, '').match(NUMBER) ?? []).map(plainNumber).sort();

const wordsOf = (text: string): string[] =>
  (text.replace(ITEM_NUMBER, '').toLowerCase().match(NUMBER_OR_WORD) ?? [])
    .map((w) => (/^\d/.test(w) ? plainNumber(w) : w))
    .sort();

const isCalculation = (text: string): boolean => numbersOf(text).length >= MIN_NUMBERS;

const exerciseKey = (text: string): string =>
  isCalculation(text) ? numbersOf(text).join(' ') : wordsOf(text).join(' ');

const partsOf = (text: string): string[] => [text, ...text.split(PART_END)];

// Why not every part: «Breite = 5 cm» alone is no exercise, so another rectangle of that width may stay.
const exercisesIn = (homework: string): string[] => [
  homework,
  ...homework.split('\n'),
  ...partsOf(homework).filter(isCalculation),
];

// Why not while it runs again or failed: the old transcription only guards the homework until the new one is there.
export const usableReading = (job: Pick<Job, 'status' | 'homework'>): HomeworkReading | undefined =>
  job.status === 'waiting' || job.status === 'approved' ? job.homework?.reading : undefined;

export const homeworkQuestions = (job: Pick<Job, 'homework'> | undefined): string[] =>
  (job?.homework?.reading?.tasks ?? []).map((t) => t.question);

// Why for every status: a rejected or approved homework is still due at school.
export const isOpenHomework = (job: HomeworkJob, since: string): boolean =>
  isHomework(job) && job.created.slice(0, 10) >= since;

export const openHomework = (jobs: readonly HomeworkJob[], since: string): string[] =>
  jobs.filter((job) => isOpenHomework(job, since)).flatMap(homeworkQuestions);

// Why by numbers: the same exercise with other words or swapped numbers has the same solution.
// Why also by part: an exercise may hold several calculations, and a text may hold one next to its result.
export function repeatsHomework(question: AskedQuestion, homework: readonly string[]): boolean {
  const open = new Set(homework.flatMap(exercisesIn).map(exerciseKey).filter(Boolean));
  return partsOf(questionText(question)).some((part) => open.has(exerciseKey(part)));
}
