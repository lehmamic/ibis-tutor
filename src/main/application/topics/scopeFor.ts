// scopeFor.ts – The scope of a practice, a sheet or a list for Ibis (shared/topics.ts, practiceScope): a plan step's
// topic, else its goal's topics; one topic; a goal's topics. Live ids; [] is the whole subject, and so is undefined
// (nothing asked for). The errors are English: they go back to Claude, which can fix its tool call.
import { practiceScope } from '../../../shared/views/topics.ts';
import type { IGoalRepository } from '../abstractions/IGoalRepository.ts';
import type { ITopicRepository } from '../abstractions/ITopicRepository.ts';

export type ScopeAsk = { stepId?: string; topicId?: string; goalId?: string };
export type ScopeDeps = { topics: Pick<ITopicRepository, 'read'>; goals: Pick<IGoalRepository, 'read'> };

export async function scopeFor(
  deps: ScopeDeps,
  kidId: string,
  subjectId: string,
  { stepId, topicId, goalId }: ScopeAsk,
): Promise<string[] | undefined> {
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
    return [topic.id];
  }
  const goal = goals.goal(goalId);
  if (!goal || goal.subject !== subjectId) throw new Error(`Unknown goal ${goalId} for subject ${subjectId}.`);
  return practiceScope(topics, undefined, goal.state);
}
