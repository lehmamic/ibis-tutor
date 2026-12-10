// plan.ts – The plan as the screens show it.
import { addDays } from '../contracts/dates.ts';
import type { PlanStep } from './goals.ts';

// The steps of the next days, day by day (for the screens).
export function daySummary(
  steps: PlanStep[],
  from: string,
  days: number,
): { date: string; steps: PlanStep[]; minutes: number }[] {
  return Array.from({ length: days }, (_, i) => {
    const date = addDays(from, i);
    const list = steps.filter((s) => s.date === date && s.status !== 'skipped');
    return { date, steps: list, minutes: list.reduce((n, s) => n + s.minutes, 0) };
  });
}
