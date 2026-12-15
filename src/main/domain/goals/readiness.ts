import type { SelfRatingLevel } from '../topics/types.ts';
import type { GoalKind } from './types.ts';

// Why 0.8: four of five right in a practice test is what a good grade asks for; secure for the whole scope needs weeks.
export const READY_SHARE = 0.8;

export type ReadinessGap = 'practise' | 'blocks' | 'practiceTest' | 'secure';

export type TopicReadiness = {
  topicId: string;
  topic: string;
  total: number;
  practised: number;
  secure: number;
  due: number;
  dueSecure: number;
  blocks: number;
  recent: { right: number; total: number };
  selfRating: { level: SelfRatingLevel; fits?: boolean } | null;
};

export type PracticeTestResult = { right: number; total: number; date: string };

export type Readiness = {
  total: number;
  practised: number;
  secure: number;
  inProgress: number;
  neverPractised: number;
  due: number;
  dueSecure: number;
  blocks: number;
  practiceTest: PracticeTestResult | null;
  finalPassMinutes: number;
  enough: boolean;
  missing: ReadinessGap[];
  topics: TopicReadiness[];
};

export type ReadinessInput = {
  kind: GoalKind;
  topics: readonly TopicReadiness[];
  practiceTest: PracticeTestResult | null;
  finalPassMinutes: number;
};

const sum = (
  topics: readonly TopicReadiness[],
  key: 'total' | 'practised' | 'secure' | 'due' | 'dueSecure' | 'blocks',
) => topics.reduce((n, t) => n + t[key], 0);

// Why an exam needs no secure scope: the last box needs weeks of spaced practice, an exam week cannot reach it.
export function goalReadiness({ kind, topics, practiceTest, finalPassMinutes }: ReadinessInput): Readiness {
  const total = sum(topics, 'total');
  const practised = sum(topics, 'practised');
  const secure = sum(topics, 'secure');
  const blocks = sum(topics, 'blocks');
  const testPassed = !!practiceTest && practiceTest.total > 0 && practiceTest.right / practiceTest.total >= READY_SHARE;
  const missing: ReadinessGap[] = [
    ...(practised < total || !total ? (['practise'] as const) : []),
    ...(blocks ? (['blocks'] as const) : []),
    ...(kind === 'exam' && !testPassed ? (['practiceTest'] as const) : []),
    ...(kind === 'topic' && secure < total ? (['secure'] as const) : []),
  ];
  return {
    total,
    practised,
    secure,
    inProgress: practised - secure,
    neverPractised: total - practised,
    due: sum(topics, 'due'),
    dueSecure: sum(topics, 'dueSecure'),
    blocks,
    practiceTest,
    finalPassMinutes,
    enough: !missing.length,
    missing,
    topics: [...topics],
  };
}
