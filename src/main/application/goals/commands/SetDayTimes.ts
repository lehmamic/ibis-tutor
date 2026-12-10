// SetDayTimes.ts – Planning together: the kid tells how many minutes it has on single days (0 = no time), never
// more than the parents allow. Days in the past are dropped. Returns the days from today on.
import { z } from 'zod';

import { DATE } from '../../../domain/goals/types.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import type { GoalDeps } from '../GoalDeps.ts';

const schema = z.object({ kidId, days: z.record(z.string(), z.unknown()).catch({}) });
type Input = z.output<typeof schema>;
type Days = Record<string, number>;

export const SetDayTimesCommand = defineCommand<Days>()('SetDayTimes', schema);

export class SetDayTimesCommandHandler implements RequestHandler<Input, Days> {
  private readonly deps: GoalDeps;

  constructor(deps: GoalDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<Days> {
    const now = this.deps.clock.today();
    const { maxMinutes, dayLimits } = await this.deps.planSettings.read(input.kidId);
    const saved: Days = { ...dayLimits };
    for (const [date, value] of Object.entries(input.days)) {
      if (!DATE.test(date) || date < now) continue;
      const minutes = Math.round(Number(value));
      if (Number.isFinite(minutes)) saved[date] = Math.max(0, Math.min(maxMinutes, minutes));
    }
    for (const date of Object.keys(saved)) if (date < now) delete saved[date];
    await this.deps.planSettings.saveDays(input.kidId, saved);
    return saved;
  }
}
