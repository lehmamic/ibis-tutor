import { GOAL_GONE } from '../../domain/goals/Goal.ts';
import type { TopicLevel } from '../../domain/goals/types.ts';
import { KidError } from '../../domain/KidError.ts';
import { goalLevels, liveScope } from '../../domain/topics/scope.ts';
import { canonical } from '../../domain/topics/Topic.ts';
import type { GoalDeps } from './GoalDeps.ts';

export type TopicLevels = Record<string, TopicLevel>;

const LEVELS: TopicLevel[] = ['known', 'unsure', 'new'];

export async function rateTopicLevels(
  deps: Pick<GoalDeps, 'goals' | 'topics'>,
  kidId: string,
  goalId: string,
  levels: Record<string, unknown>,
): Promise<TopicLevels> {
  const goal = (await deps.goals.load(kidId)).goal(goalId);
  if (!goal || !goal.isActive) throw new KidError(GOAL_GONE);
  const all = (await deps.topics.read(kidId)).list();
  const state = goal.state;
  const next: TopicLevels = goalLevels<TopicLevel>(all, state);
  const keys = liveScope(all, state.scope.topicIds);
  for (const [given, level] of Object.entries(levels)) {
    const topic = canonical(all, given)?.id ?? given;
    if (keys.includes(topic) && LEVELS.includes(level as TopicLevel)) next[topic] = level as TopicLevel;
  }
  goal.rateTopics(next);
  return next;
}
