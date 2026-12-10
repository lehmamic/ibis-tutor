import { z } from 'zod';

import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import { type PlanOverview, planOverview, type PlanOverviewDeps } from '../planOverview.ts';

const schema = z.object({ kidId });
type Input = z.output<typeof schema>;

export const GetPlanQuery = defineQuery<PlanOverview>()('GetPlan', schema);

export class GetPlanQueryHandler implements RequestHandler<Input, PlanOverview> {
  private readonly deps: PlanOverviewDeps;

  constructor(deps: PlanOverviewDeps) {
    this.deps = deps;
  }

  handle({ kidId }: Input): Promise<PlanOverview> {
    return planOverview(this.deps, kidId);
  }
}
