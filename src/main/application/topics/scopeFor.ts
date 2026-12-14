import type { GoalBook } from '../../domain/goals/GoalBook.ts';
import { inTopics, practiceScope, WHOLE_SUBJECT } from '../../domain/topics/scope.ts';
import { canonical } from '../../domain/topics/Topic.ts';
import type { PracticeScope, TopicProps } from '../../domain/topics/types.ts';
import type { IGoalRepository } from '../abstractions/IGoalRepository.ts';
import type { ITopicRepository } from '../abstractions/ITopicRepository.ts';

export type ScopeAsk = { stepId?: string; topicId?: string; goalId?: string; wholeSubject?: boolean };
export type ScopeSource = { topics: readonly TopicProps[]; goals: GoalBook; subjectId: string };
export type ScopeDeps = { topics: Pick<ITopicRepository, 'read'>; goals: Pick<IGoalRepository, 'read'> };

export async function scopeFor(
  deps: ScopeDeps,
  kidId: string,
  subjectId: string,
  ask: ScopeAsk,
): Promise<PracticeScope | undefined> {
  if (!ask.stepId && !ask.topicId && !ask.goalId) return undefined;
  const [book, goals] = await Promise.all([deps.topics.read(kidId), deps.goals.read(kidId)]);
  return askedScope({ topics: book.list(), goals, subjectId }, ask);
}

export function askedScope(source: ScopeSource, ask: ScopeAsk): PracticeScope {
  const { topics } = source;
  const { scope, owner, isStep } = outerScope(source, ask);
  const topic = askedTopic(source, ask.topicId);
  if (!topic) return scope;
  if (!inTopics(topics, scope.topicIds, topic.id))
    throw new Error(
      `${owner} practises the topics [${scope.topicIds.join(', ')}], not ${topic.id}. Leave topicId out or use one of them.`,
    );
  return isStep ? scope : { ...scope, topicIds: [topic.id] };
}

type OuterScope = { scope: PracticeScope; owner: string; isStep: boolean };

function outerScope({ topics, goals, subjectId }: ScopeSource, ask: ScopeAsk): OuterScope {
  const { stepId, wholeSubject } = ask;
  const step = stepId ? goals.step(stepId) : undefined;
  if (stepId && step?.state.subject !== subjectId) throw new Error(`Unknown step ${stepId} for subject ${subjectId}.`);
  const goal = goals.goal(step ? step.goalId : ask.goalId);
  if (!step && ask.goalId && goal?.subject !== subjectId)
    throw new Error(`Goal ${ask.goalId} is not a goal of subject ${subjectId}. Use a goalId from get_overview.`);
  return {
    scope: wholeSubject ? WHOLE_SUBJECT : practiceScope(topics, step?.state, goal?.state),
    owner: step ? `Step ${step.id}` : goal ? `Goal ${goal.id}` : `Subject ${subjectId}`,
    isStep: !!step,
  };
}

function askedTopic({ topics, subjectId }: ScopeSource, topicId: string | undefined): TopicProps | undefined {
  if (!topicId) return undefined;
  const topic = canonical(topics, topicId);
  if (topic?.subject !== subjectId)
    throw new Error(
      `Unknown topic ${topicId} for subject ${subjectId}. Use a topic id of this subject from get_overview, or leave topicId out.`,
    );
  return topic;
}
