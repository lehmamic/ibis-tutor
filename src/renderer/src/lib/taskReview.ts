import type { QuestionPart, TaskCheck } from '../../../shared/views/content.ts';
import type { InboxJob, MaterialResult } from '../../../shared/views/material.ts';

type ReviewTask = MaterialResult['tasks'][number];

export type ReviewItem = { task: ReviewTask; unchecked: boolean };

const WAY = { substitute: 'eingesetzt', reverse: 'Umkehrrechnung', secondWay: 'zweiter Weg' } as const;

export const checkText = (check: TaskCheck | undefined): string =>
  check ? `${WAY[check.way]}, ${check.script ? 'mit Skript' : 'ohne Skript'}` : 'ohne Prüfung';

function rank({ task, unchecked }: ReviewItem): number {
  if (task.reading === 'unsure') return 0;
  if (task.reading === 'inferred') return 1;
  return unchecked ? 2 : 3;
}

export function reviewOrder(tasks: readonly ReviewTask[], unchecked: readonly number[] = []): ReviewItem[] {
  return tasks.map((task, i) => ({ task, unchecked: unchecked.includes(i) })).sort((a, b) => rank(a) - rank(b));
}

export const needsReview = (job: Pick<InboxJob, 'status' | 'result' | 'unchecked'>): boolean =>
  job.status === 'waiting' &&
  (!!job.unchecked?.length || !!job.result?.tasks.some((task) => task.reading === 'unsure'));

export const questionText = (question: readonly QuestionPart[]): string =>
  question.map((part) => (typeof part === 'string' ? part : part.big)).join('');
