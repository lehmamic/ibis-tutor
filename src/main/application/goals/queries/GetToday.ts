// GetToday.ts – Today's open steps of a kid, as Ibis sees them.
import { z } from 'zod';

import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import type { GoalDeps } from '../GoalDeps.ts';
import { type StepBrief, todaysSteps } from '../overview.ts';

const schema = z.object({ kidId });
type Input = z.output<typeof schema>;

export const GetTodayQuery = defineQuery<StepBrief[]>()('GetToday', schema);

export class GetTodayQueryHandler implements RequestHandler<Input, StepBrief[]> {
  private readonly deps: Pick<GoalDeps, 'goals' | 'topics' | 'clock'>;

  constructor(deps: Pick<GoalDeps, 'goals' | 'topics' | 'clock'>) {
    this.deps = deps;
  }

  async handle({ kidId }: Input): Promise<StepBrief[]> {
    const [book, topics] = await Promise.all([
      this.deps.goals.read(kidId),
      this.deps.topics.read(kidId).then((b) => b.list()),
    ]);
    return todaysSteps(
      topics,
      book.steps.map((s) => s.state),
      this.deps.clock.today(),
    );
  }
}
