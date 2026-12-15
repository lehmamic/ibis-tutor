import { addDays } from '../../../shared/contracts/dates.ts';
import type { PlanStepProps } from '../../domain/goals/types.ts';

// Why up to three days: a final pass longer than three steps is a plan of its own, not a last look at the scope.
export const FINAL_PASS_DAYS = 3;
export const FINAL_PASS_LATEST = 1;
export const FINAL_PASS_EARLIEST = 2;
export const FOLLOW_UP_KINDS: readonly PlanStepProps['kind'][] = ['review', 'practice'];

type Step = Pick<PlanStepProps, 'date' | 'kind' | 'status'>;

export type FinalPassCheck = {
  examDate: string;
  today: string;
  steps: readonly Step[];
  usable: (date: string) => boolean;
};

export const isFinalPass = (s: Step): boolean => s.kind === 'finalPass' && s.status !== 'skipped';

// Why a free day before the exam opens every earlier day: a free weekend before a Monday exam must not make the plan impossible.
export function finalPassErrors({ examDate, today, steps, usable }: FinalPassCheck): string[] {
  const dayBefore = addDays(examDate, -FINAL_PASS_LATEST);
  const twoBefore = addDays(examDate, -FINAL_PASS_EARLIEST);
  if (dayBefore < today) return [];
  const open = (d: string) => d >= today && usable(d);
  const window = [twoBefore, dayBefore];
  const best = window.filter(open);
  const latest = steps
    .filter(isFinalPass)
    .map((s) => s.date)
    .sort()
    .at(-1);
  const where = best.length ? `on ${best.join(' or ')}` : `on a day before the exam`;
  if (!latest)
    return [
      `An exam plan needs a final pass (kind finalPass) over the whole scope ${where}, one or two days before the exam on ${examDate}. When the scope is too much for one step, add more finalPass steps on the days before.`,
    ];
  if (best.length && !window.includes(latest))
    return [
      `The last final pass is on ${latest}; it must be ${where}, one or two days before the exam on ${examDate}.`,
    ];
  const followUp = steps.some(
    (s) => s.date === dayBefore && s.status !== 'skipped' && FOLLOW_UP_KINDS.includes(s.kind),
  );
  if (latest === twoBefore && open(dayBefore) && !followUp)
    return [
      `The final pass is on ${twoBefore}: add a review step on ${dayBefore} so that its mistakes come again the next day.`,
    ];
  return [];
}
