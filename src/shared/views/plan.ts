import { addDays } from '../contracts/dates.ts';
import type { PlanStep } from './goals.ts';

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
