import type { PlanStepProps } from '../../domain/goals/types.ts';
import { canonical } from '../../domain/topics/Topic.ts';
import type { TopicProps } from '../../domain/topics/types.ts';

export type StepBrief = Pick<
  PlanStepProps,
  'id' | 'date' | 'kind' | 'title' | 'minutes' | 'focus' | 'topicId' | 'medium'
>;

export const brief = (topics: TopicProps[], s: Readonly<PlanStepProps>): StepBrief => {
  const topic = canonical(topics, s.topicId);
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

export const todaysSteps = (topics: TopicProps[], steps: Readonly<PlanStepProps>[], today: string): StepBrief[] =>
  steps.filter((s) => s.date === today && s.status === 'open').map((s) => brief(topics, s));
