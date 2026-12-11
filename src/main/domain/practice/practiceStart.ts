import type { Goal } from '../goals/Goal.ts';
import { GOAL_GONE } from '../goals/Goal.ts';
import type { GoalBook } from '../goals/GoalBook.ts';
import type { PlanStep } from '../goals/PlanStep.ts';
import { STEP_GONE } from '../goals/PlanStep.ts';
import { KidError } from '../KidError.ts';
import { practiceScope, WHOLE_SUBJECT } from '../topics/scope.ts';
import type { Topic } from '../topics/Topic.ts';
import { TOPIC_GONE } from '../topics/Topic.ts';
import type { TopicBook } from '../topics/TopicBook.ts';
import type { PracticeScope } from '../topics/types.ts';

export const SUBJECT_GONE = 'Dieses Fach gibt es nicht mehr. Lade die Seite neu.';
export const TOPIC_SUBJECT_GONE = 'Das Fach dieses Themas gibt es nicht mehr.';
export const TOPIC_OF_OTHER_SUBJECT = 'Dieses Thema gehört zu einem anderen Fach.';
export const GOAL_OF_OTHER_SUBJECT = 'Dieses Ziel gehört zu einem anderen Fach.';

export type PracticeStartRequest = {
  subjectId?: string;
  stepId?: string;
  goalId?: string;
  topicId?: string;
  wholeSubject?: boolean;
};

export type ResolvedPracticeStart<S> = {
  subject?: S;
  step?: PlanStep;
  goal?: Goal;
  topic?: Topic;
  scope: PracticeScope;
  goalId?: string;
};

export type PracticeStartFacts<S> = { book: TopicBook; goals: GoalBook; subjects: readonly S[] };

function findStep(goals: GoalBook, stepId: string | undefined, subjectId: string | undefined): PlanStep | undefined {
  if (!stepId) return undefined;
  const step = goals.step(stepId);
  if (!step || (subjectId && step.state.subject !== subjectId)) throw new KidError(STEP_GONE);
  return step;
}

function findTopic(book: TopicBook, topicId: string | undefined, subjectId: string | undefined): Topic | undefined {
  if (!topicId) return undefined;
  const topic = book.canonical(topicId);
  if (!topic) throw new KidError(TOPIC_GONE);
  if (subjectId && topic.subject !== subjectId) throw new KidError(TOPIC_OF_OTHER_SUBJECT);
  return topic;
}

function findGoal(goals: GoalBook, goalId: string | undefined, subjectId: string | undefined): Goal | undefined {
  if (!goalId) return undefined;
  const goal = goals.goal(goalId);
  if (!goal?.isActive) throw new KidError(GOAL_GONE);
  if (subjectId && goal.subject !== subjectId) throw new KidError(GOAL_OF_OTHER_SUBJECT);
  return goal;
}

// Why the precedence step, topic, goal: Ibis may send a topic together with a goal that was dropped meanwhile.
export function resolvePracticeStart<S extends { id: string }>(
  request: PracticeStartRequest,
  { book, goals, subjects }: PracticeStartFacts<S>,
): ResolvedPracticeStart<S> {
  const asked = request.subjectId || undefined;
  const step = findStep(goals, request.stepId, asked);
  const topic = step ? undefined : findTopic(book, request.topicId, asked);
  const goal = step || topic ? undefined : findGoal(goals, request.goalId, asked);
  const subjectId = step?.state.subject ?? topic?.subject ?? goal?.subject ?? asked;
  const subject = subjectId ? subjects.find((s) => s.id === subjectId) : undefined;
  if (subjectId && !subject) throw new KidError(topic ? TOPIC_SUBJECT_GONE : SUBJECT_GONE);
  const topics = book.list();
  const scope = request.wholeSubject
    ? WHOLE_SUBJECT
    : step
      ? practiceScope(topics, step.state, goals.goal(step.goalId)?.state)
      : topic
        ? { topicIds: [topic.id] }
        : goal
          ? practiceScope(topics, undefined, goal.state)
          : WHOLE_SUBJECT;
  const goalId = request.wholeSubject ? undefined : (step?.goalId ?? goal?.id);
  return {
    ...(subject ? { subject } : {}),
    ...(step ? { step } : {}),
    ...(goal ? { goal } : {}),
    ...(topic ? { topic } : {}),
    scope,
    ...(goalId ? { goalId } : {}),
  };
}
