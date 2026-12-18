import { addDays } from '../../../shared/contracts/dates.ts';
import { HOMEWORK_OPEN_DAYS, openHomework, repeatsHomework } from '../../domain/material/homework.ts';
import { RuleError } from '../../domain/RuleError.ts';
import type { IClock } from '../abstractions/IClock.ts';
import type { IJobRepository } from '../abstractions/IJobRepository.ts';

export type HomeworkDeps = { jobs: Pick<IJobRepository, 'readAll'>; clock: Pick<IClock, 'today'> };

export const REPEATS_HOMEWORK = new RuleError(
  'Diese Aufgabe gehört zu deiner Hausaufgabe. Die löst du selbst.',
  "This exercise has the numbers of the kid's open homework: the app would show its solution. Use other numbers or another task.",
);

export const homeworkSince = (today: string): string => addDays(today, -HOMEWORK_OPEN_DAYS);

export const homeworkNow = async ({ jobs, clock }: HomeworkDeps, kidId: string): Promise<string[]> =>
  openHomework(await jobs.readAll(kidId), homeworkSince(clock.today()));

export function refuseHomework(question: Parameters<typeof repeatsHomework>[0], homework: readonly string[]): void {
  if (repeatsHomework(question, homework)) throw REPEATS_HOMEWORK;
}
