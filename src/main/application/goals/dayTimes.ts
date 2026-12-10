import type { DayMinutes } from '../../domain/goals/DayTimes.ts';
import type { GoalDeps } from './GoalDeps.ts';

export async function saveDayTimes(
  deps: Pick<GoalDeps, 'planSettings' | 'days' | 'clock'>,
  kidId: string,
  change: Record<string, unknown>,
): Promise<DayMinutes> {
  const [{ maxMinutes }, days] = await Promise.all([deps.planSettings.read(kidId), deps.days.load(kidId)]);
  return days.set(change, deps.clock.today(), maxMinutes);
}
