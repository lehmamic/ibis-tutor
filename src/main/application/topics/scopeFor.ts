import { practiceScope } from '../../domain/topics/scope.ts';
import type { PracticeScope } from '../../domain/topics/types.ts';
import type { IGoalRepository } from '../abstractions/IGoalRepository.ts';
import type { ITopicRepository } from '../abstractions/ITopicRepository.ts';

export type ScopeAsk = { stepId?: string; topicId?: string; goalId?: string };
export type ScopeDeps = { topics: Pick<ITopicRepository, 'read'>; goals: Pick<IGoalRepository, 'read'> };

export async function scopeFor(
  deps: ScopeDeps,
  kidId: string,
  subjectId: string,
  { stepId, topicId, goalId }: ScopeAsk,
): Promise<PracticeScope | undefined> {
  if (!stepId && !topicId && !goalId) return undefined;
  const [book, goals] = await Promise.all([deps.topics.read(kidId), deps.goals.read(kidId)]);
  const topics = book.list();
  if (stepId) {
    const step = goals.step(stepId);
    if (!step || step.state.subject !== subjectId) throw new Error(`Unknown step ${stepId} for subject ${subjectId}.`);
    return practiceScope(topics, step.state, goals.goal(step.goalId)?.state);
  }
  if (topicId) {
    const topic = book.canonical(topicId);
    if (!topic || topic.subject !== subjectId)
      throw new Error(
        `Unknown topic ${topicId} for subject ${subjectId}. Use a topic id of this subject from get_overview, or leave topicId out.`,
      );
    return { topicIds: [topic.id] };
  }
  const goal = goals.goal(goalId);
  if (!goal || goal.subject !== subjectId) throw new Error(`Unknown goal ${goalId} for subject ${subjectId}.`);
  return practiceScope(topics, undefined, goal.state);
}
