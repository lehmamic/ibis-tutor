import { z } from 'zod';

import { GOAL_GONE } from '../../../domain/goals/Goal.ts';
import type { GoalProps } from '../../../domain/goals/types.ts';
import { KidError } from '../../../domain/KidError.ts';
import { isResolved, subjectScope } from '../../../domain/topics/scope.ts';
import type { Actor } from '../../abstractions/ICurrentActor.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { filledText, kidId, optionalList, optionalText, requiredText, token } from '../../schemas.ts';
import { SUBJECT_GONE } from '../addGoal.ts';
import type { GoalDeps } from '../GoalDeps.ts';
import { aimArg, limitChange, scopeArgs } from '../scopeArgs.ts';
import { checkChangedScope } from '../scopeResolution.ts';
import { cleanNames, goalTopics, stepTopicOf, withNames } from '../stepTopics.ts';

export const updateGoalArgs = {
  goalId: requiredText(60),
  title: optionalText(80),
  date: optionalText(10),
  aim: aimArg,
  scope: scopeArgs.optional(),
};

const schema = z.object({
  kidId,
  token: token.optional(),
  ...updateGoalArgs,
  newTopics: optionalList(10, 40),
  subject: filledText(20),
});
type Input = z.output<typeof schema>;

const namesOf = (input: Input, actor: Actor) => (actor === 'kid' ? cleanNames(input.newTopics) : []);

export const UpdateGoalCommand = defineCommand<GoalProps>()('UpdateGoal', schema, {
  contentLock: (input, actor) => namesOf(input, actor).length > 0,
});

export class UpdateGoalCommandHandler implements RequestHandler<Input, GoalProps> {
  private readonly deps: GoalDeps;

  constructor(deps: GoalDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<GoalProps> {
    const { kidId } = input;
    const book = await this.deps.goals.load(kidId);
    const goal = book.goal(input.goalId);
    if (!goal || !goal.isActive) throw new KidError(GOAL_GONE);
    if (input.subject !== undefined && !(await this.deps.subjects.exists(kidId, input.subject)))
      throw new KidError(SUBJECT_GONE);
    if (input.date !== undefined) goal.checkDate(input.date, this.deps.clock.today());
    const subject = input.subject ?? goal.subject;
    const topicBook = await this.deps.topics.load(kidId);
    const before = topicBook.list();
    const given = input.scope?.topicIds
      ? goalTopics(before, subject, input.scope.topicIds)
      : subjectScope(before, subject, goal.topicIds);
    const limit = input.scope?.limit && limitChange(input.scope.limit);
    const scope = goal.scopeAfter({ subject: input.subject, topicIds: given, ...(limit ? { limit } : {}) });
    const check = input.scope
      ? await checkChangedScope(this.deps, kidId, subject, scope, before, isResolved(limit))
      : 'ok';
    const fresh = withNames(
      before,
      subject,
      given,
      namesOf(input, this.deps.actor.actor),
      (name) =>
        topicBook.findOrAdd(subject, name, 'goal', { id: this.deps.ids.newId('tp'), created: this.deps.clock.now() })
          .state,
    );
    const topics = topicBook.list();
    book.changeGoal(
      goal,
      {
        title: input.title,
        aim: input.aim,
        subject: input.subject,
        topicIds: fresh.ids,
        ...(limit ? { limit } : {}),
        ...(input.scope?.listening === undefined ? {} : { listening: input.scope.listening }),
        ...(check === 'reopen' ? { openLimit: true } : {}),
        date: input.date,
      },
      fresh.made,
      (g, id) => stepTopicOf(topics, g, id),
    );
    return goal.state;
  }
}
