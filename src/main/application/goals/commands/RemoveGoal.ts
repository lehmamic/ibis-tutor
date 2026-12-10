import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, requiredText, token } from '../../schemas.ts';
import type { GoalDeps } from '../GoalDeps.ts';

export const removeGoalArgs = { goalId: requiredText(60) };

const schema = z.object({ kidId, token: token.optional(), ...removeGoalArgs });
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
