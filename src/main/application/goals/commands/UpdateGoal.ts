// UpdateGoal.ts – The kid or Ibis changes a goal (title, date, topics, subject). For an exam, its appointment moves
// along; open steps on or after a new exam date are removed, and Ibis hears about it and plans again.
import { z } from 'zod';

import { GOAL_GONE } from '../../../domain/goals/Goal.ts';
import type { GoalProps } from '../../../domain/goals/types.ts';
import { KidError } from '../../../domain/KidError.ts';
import type { Actor } from '../../abstractions/ICurrentActor.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { filledText, kidId, optionalList, optionalText, text } from '../../schemas.ts';
import { SUBJECT_GONE, topicLines } from '../addGoal.ts';
import type { GoalDeps } from '../GoalDeps.ts';
import { cleanNames, goalTopics, liveIds, stepTopicOf, withNames } from '../stepTopics.ts';

const schema = z.object({
  kidId,
  goalId: text(60),
  title: optionalText(80),
  // "" takes the date away (not for an exam).
  date: optionalText(10),
  topics: optionalList(30, 120),
  topicIds: optionalList(20, 60),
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
    // Topics: the ones given, else the ones that still belong to the (maybe new) subject.
    const topicBook = await this.deps.topics.load(kidId);
    const before = topicBook.list();
    const given = input.topicIds
      ? goalTopics(before, subject, input.topicIds)
      : liveIds(before, subject, goal.topicIds);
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
        topics: input.topics && topicLines(input.topics),
        subject: input.subject,
        topicIds: fresh.ids,
        date: input.date,
      },
      fresh.made,
      (g, id) => stepTopicOf(topics, g, id),
    );
    return goal.state;
  }
}
