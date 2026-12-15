import { z } from 'zod';

import type { ReadinessView } from '../../../../shared/views/plan.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import { type ReadinessDeps, readinessOf } from '../readiness.ts';

const schema = z.object({ kidId });
type Input = z.output<typeof schema>;

export const GetGoalReadinessQuery = defineQuery<Record<string, ReadinessView>>()('GetGoalReadiness', schema);

export class GetGoalReadinessQueryHandler implements RequestHandler<Input, Record<string, ReadinessView>> {
  private readonly deps: ReadinessDeps;

  constructor(deps: ReadinessDeps) {
    this.deps = deps;
  }

  async handle({ kidId }: Input): Promise<Record<string, ReadinessView>> {
    const book = await this.deps.goals.read(kidId);
    const goals = book.goals.filter((g) => g.isActive).map((g) => g.state);
    const readiness = await readinessOf(
      this.deps,
      kidId,
      goals,
      book.steps.map((s) => s.state),
    );
    return Object.fromEntries(readiness);
  }
}
