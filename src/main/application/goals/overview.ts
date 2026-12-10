// overview.ts – How Ibis sees a plan step: short, with its live topic.
import type { Topic } from '../../../shared/views/topics.ts';
import { canonicalTopic } from '../../../shared/views/topics.ts';
import type { PlanStepProps } from '../../domain/goals/types.ts';

export type StepBrief = Pick<
  PlanStepProps,
  'id' | 'date' | 'kind' | 'title' | 'minutes' | 'focus' | 'topicId' | 'medium'
>;

export const brief = (topics: Topic[], s: Readonly<PlanStepProps>): StepBrief => {
  const topic = canonicalTopic(topics, s.topicId);
  return {
    id: s.id,
    date: s.date,
    kind: s.kind,
    title: s.title,
    minutes: s.minutes,
    focus: s.focus,
    ...(topic ? { topicId: topic.id } : {}),
    ...(s.medium ? { medium: s.medium } : {}),
  };
};

export const todaysSteps = (topics: Topic[], steps: Readonly<PlanStepProps>[], today: string): StepBrief[] =>
  steps.filter((s) => s.date === today && s.status === 'open').map((s) => brief(topics, s));
