import { z } from 'zod';

import type { Actor } from '../../abstractions/ICurrentActor.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { filledText, kidId, list, requiredText, strictOneOf, token } from '../../schemas.ts';
import { type AddedGoal, addGoal } from '../addGoal.ts';
import type { GoalDeps } from '../GoalDeps.ts';
import { aimArg, scopeArgs } from '../scopeArgs.ts';
import { cleanNames } from '../stepTopics.ts';

export const addGoalArgs = {
  title: requiredText(80),
  subject: requiredText(20),
  kind: strictOneOf(['exam', 'topic']),
  date: filledText(10),
  aim: aimArg,
  scope: scopeArgs.optional(),
};

const schema = z.object({ kidId, token: token.optional(), ...addGoalArgs, newTopics: list(10, 40) });
type Input = z.output<typeof schema>;

const namesOf = (input: Input, actor: Actor) => (actor === 'kid' ? cleanNames(input.newTopics) : []);

export const AddGoalCommand = defineCommand<AddedGoal>()('AddGoal', schema, {
  contentLock: (input, actor) => namesOf(input, actor).length > 0,
});

export class AddGoalCommandHandler implements RequestHandler<Input, AddedGoal> {
  private readonly deps: GoalDeps;

  constructor(deps: GoalDeps) {
    this.deps = deps;
  }

  handle(input: Input): Promise<AddedGoal> {
    return addGoal(this.deps, input, namesOf(input, this.deps.actor.actor));
  }
}
