// AddGoal.ts – The kid or Ibis adds a learning goal: an exam (with a date in the future) or a topic. It gets a first
// plan by the fixed rule. Only the kid can name new topics here; Ibis takes topics from the material.
import { z } from 'zod';

import type { GoalKind } from '../../../domain/goals/types.ts';
import type { Actor } from '../../abstractions/ICurrentActor.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { filledText, kidId, list, text } from '../../schemas.ts';
import { type AddedGoal, addGoal } from '../addGoal.ts';
import type { GoalDeps } from '../GoalDeps.ts';
import { cleanNames } from '../stepTopics.ts';

const schema = z.object({
  kidId,
  title: text(80),
  subject: text(20),
  kind: z
    .unknown()
    .optional()
    .transform((k): GoalKind => (k === 'exam' ? 'exam' : 'topic')),
  date: filledText(10),
  topics: list(30, 120),
  topicIds: list(20, 60),
  newTopics: list(10, 40),
});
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
