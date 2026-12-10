import type { PlanStepProps } from './types.ts';

export type DayOfSteps<S> = { date: string; steps: S[]; minutes: number };

export function daySummary<S extends Pick<PlanStepProps, 'date' | 'status' | 'minutes'>>(
  steps: S[],
  dates: string[],
): DayOfSteps<S>[] {
  return dates.map((date) => {
    const list = steps.filter((s) => s.date === date && s.status !== 'skipped');
    return { date, steps: list, minutes: list.reduce((n, s) => n + s.minutes, 0) };
  });
}
