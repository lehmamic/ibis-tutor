import type { QuestionPart, TaskCheck } from '../../../shared/views/content.ts';
import type { Listen } from '../../../shared/views/languages.ts';
import type { InboxJob, MaterialResult } from '../../../shared/views/material.ts';

type ReviewTask = MaterialResult['tasks'][number];

export type ReviewItem = { task: ReviewTask; unchecked: boolean };

const WAY = { substitute: 'eingesetzt', reverse: 'Umkehrrechnung', secondWay: 'zweiter Weg' } as const;

const checkText = (check: TaskCheck): string => `${WAY[check.way]}, ${check.script ? 'mit Skript' : 'ohne Skript'}`;

export function checkNote(task: Pick<ReviewTask, 'check'>, unchecked: boolean): string {
  if (unchecked) return 'Lösung ohne Prüfung';
  return task.check ? `Lösung geprüft: ${checkText(task.check)}` : '';
}

function rank({ task, unchecked }: ReviewItem): number {
  if (task.reading === 'unsure') return 0;
  if (task.reading === 'inferred') return 1;
  return unchecked ? 2 : 3;
}

export function reviewOrder(tasks: readonly ReviewTask[], unchecked: readonly number[] = []): ReviewItem[] {
  return tasks.map((task, i) => ({ task, unchecked: unchecked.includes(i) })).sort((a, b) => rank(a) - rank(b));
}

export type ReviewText = { id: string; listen: Listen; items: ReviewItem[] };

export function listeningTexts(items: readonly ReviewItem[]): ReviewText[] {
  const texts = new Map<string, ReviewText>();
  for (const item of items) {
    const { listen } = item.task;
    if (!listen) continue;
    const id = listen.textId ?? `alone-${texts.size}`;
    const text = texts.get(id) ?? { id, listen, items: [] };
    texts.set(id, { ...text, items: [...text.items, item] });
  }
  return [...texts.values()];
}

export const needsReview = (job: Pick<InboxJob, 'status' | 'result' | 'unchecked'>): boolean =>
  job.status === 'waiting' &&
  (!!job.unchecked?.length || !!job.result?.tasks.some((task) => task.reading === 'unsure'));

export const questionText = (question: readonly QuestionPart[]): string =>
  question.map((part) => (typeof part === 'string' ? part : part.big)).join('');
