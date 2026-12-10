import { z } from 'zod';

import { addDays } from '../../../../shared/contracts/dates.ts';
import { type DayOfSteps, daySummary } from '../../../domain/goals/daySummary.ts';
import type { PlanStepProps } from '../../../domain/goals/types.ts';
import { levelFromStars } from '../../../domain/progress/level.ts';
import type { IProfileRepository } from '../../abstractions/IProfileRepository.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import type { GoalDeps } from '../GoalDeps.ts';

const WEEK_DAYS = 7;

const schema = z.object({ kidId });
type Input = z.output<typeof schema>;

export type TodaySummary = { level: number; rest: number; week: DayOfSteps<PlanStepProps>[] };

type Deps = Pick<GoalDeps, 'goals' | 'clock'> & { profiles: Pick<IProfileRepository, 'read'> };

export const GetTodaySummaryQuery = defineQuery<TodaySummary>()('GetTodaySummary', schema);

export class GetTodaySummaryQueryHandler implements RequestHandler<Input, TodaySummary> {
  private readonly deps: Deps;

  constructor(deps: Deps) {
    this.deps = deps;
  }

  async handle({ kidId }: Input): Promise<TodaySummary> {
    const [profile, book] = await Promise.all([this.deps.profiles.read(kidId), this.deps.goals.read(kidId)]);
    const today = this.deps.clock.today();
    const dates = Array.from({ length: WEEK_DAYS }, (_, i) => addDays(today, i));
    return {
      ...levelFromStars(profile.state.stars),
      week: daySummary(
        book.steps.map((s) => ({ ...s.state })),
        dates,
      ),
    };
  }
}
