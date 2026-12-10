import { z } from 'zod';

import type { DayMinutes } from '../../../domain/goals/DayTimes.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import { saveDayTimes } from '../dayTimes.ts';
import type { GoalDeps } from '../GoalDeps.ts';

const schema = z.object({ kidId, days: z.record(z.string(), z.unknown()).catch({}) });
type Input = z.output<typeof schema>;

export const SetDayTimesCommand = defineCommand<DayMinutes>()('SetDayTimes', schema);

export class SetDayTimesCommandHandler implements RequestHandler<Input, DayMinutes> {
  private readonly deps: GoalDeps;

  constructor(deps: GoalDeps) {
    this.deps = deps;
  }

  handle(input: Input): Promise<DayMinutes> {
    return saveDayTimes(this.deps, input.kidId, input.days);
  }
}
