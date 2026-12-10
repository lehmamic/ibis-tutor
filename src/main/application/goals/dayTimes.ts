import { DATE } from '../../domain/goals/types.ts';
import type { GoalDeps } from './GoalDeps.ts';

export type DayTimes = Record<string, number>;

export async function saveDayTimes(
  deps: Pick<GoalDeps, 'planSettings' | 'clock'>,
  kidId: string,
  days: Record<string, unknown>,
): Promise<DayTimes> {
  const now = deps.clock.today();
  const { maxMinutes, dayLimits } = await deps.planSettings.read(kidId);
  const saved: DayTimes = { ...dayLimits };
  for (const [date, value] of Object.entries(days)) {
    if (!DATE.test(date) || date < now) continue;
    const minutes = Math.round(Number(value));
    if (Number.isFinite(minutes)) saved[date] = Math.max(0, Math.min(maxMinutes, minutes));
  }
  for (const date of Object.keys(saved)) if (date < now) delete saved[date];
  await deps.planSettings.saveDays(kidId, saved);
  return saved;
}
