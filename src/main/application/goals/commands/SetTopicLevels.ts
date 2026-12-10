// SetTopicLevels.ts – Planning together: how well the kid knows each topic of a goal («kann ich», «unsicher», «neu»).
// The keys are the goal's live topic ids as the form shows them (a goal without them: its free lines). An answer
// for a topic that was merged meanwhile counts for the topic it went into.
import { z } from 'zod';

import { canonicalTopic, goalLevels, liveScope } from '../../../../shared/views/topics.ts';
import { GOAL_GONE } from '../../../domain/goals/Goal.ts';
import type { TopicLevel } from '../../../domain/goals/types.ts';
import { KidError } from '../../../domain/KidError.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, text } from '../../schemas.ts';
import type { GoalDeps } from '../GoalDeps.ts';

const schema = z.object({ kidId, goalId: text(60), levels: z.record(z.string(), z.unknown()).catch({}) });
type Input = z.output<typeof schema>;
type Levels = Record<string, TopicLevel>;

export const SetTopicLevelsCommand = defineCommand<Levels>()('SetTopicLevels', schema);

const LEVELS: TopicLevel[] = ['known', 'unsure', 'new'];

export class SetTopicLevelsCommandHandler implements RequestHandler<Input, Levels> {
  private readonly deps: GoalDeps;

  constructor(deps: GoalDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<Levels> {
    const goal = (await this.deps.goals.load(input.kidId)).goal(input.goalId);
    if (!goal || !goal.isActive) throw new KidError(GOAL_GONE);
    const all = (await this.deps.topics.read(input.kidId)).list();
    const state = goal.state;
    const next: Levels = goalLevels<TopicLevel>(all, state);
    const byIds = Boolean(state.topicIds?.length);
    const keys = byIds ? liveScope(all, state.topicIds ?? []) : state.topics;
    for (const [given, level] of Object.entries(input.levels)) {
      const topic = byIds ? (canonicalTopic(all, given)?.id ?? given) : given;
      if (keys.includes(topic) && LEVELS.includes(level as TopicLevel)) next[topic] = level as TopicLevel;
    }
    goal.rateTopics(next);
    return next;
  }
}
