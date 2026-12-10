// RemoveGoal.ts – A goal is deleted: it is dropped, its open steps go away, and an exam's appointment too.
import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, text } from '../../schemas.ts';
import type { GoalDeps } from '../GoalDeps.ts';

const schema = z.object({ kidId, goalId: text(60) });
type Input = z.output<typeof schema>;

export const RemoveGoalCommand = defineCommand()('RemoveGoal', schema);

export class RemoveGoalCommandHandler implements RequestHandler<Input, void> {
  private readonly deps: GoalDeps;

  constructor(deps: GoalDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<void> {
    (await this.deps.goals.load(input.kidId)).removeGoal(input.goalId);
  }
}
