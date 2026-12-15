import type { LearningProgress } from '../methods/types.ts';

export const MAX_SESSION_STARS = 400;

export type RewardKind = 'firstTry' | 'secondTry' | 'boxUp' | 'secure' | 'topic' | 'block' | 'step';

export const STARS: Readonly<Record<RewardKind, number>> = {
  firstTry: 2,
  secondTry: 1,
  boxUp: 40,
  secure: 60,
  topic: 100,
  block: 60,
  step: 40,
};

export type RewardPart = { kind: RewardKind; count: number; stars: number };
export type Reward = { total: number; parts: RewardPart[] };

export type RewardFacts = {
  firstTry: number;
  secondTry: number;
  progress?: Pick<LearningProgress, 'boxMoves' | 'newlySecure' | 'securedTopics'>;
  overcomeBlocks?: number;
  stepsDone?: number;
};

export const answerStars = (attempt: number): number =>
  attempt === 1 ? STARS.firstTry : attempt === 2 ? STARS.secondTry : 0;

const counted = (n: unknown): number => Math.max(0, Math.floor(Number(n) || 0));

export function rewardOf(facts: RewardFacts): Reward {
  const counts: [RewardKind, number][] = [
    ['firstTry', counted(facts.firstTry)],
    ['secondTry', counted(facts.secondTry)],
    ['boxUp', counted(facts.progress?.boxMoves)],
    ['secure', counted(facts.progress?.newlySecure)],
    ['topic', counted(facts.progress?.securedTopics)],
    ['block', counted(facts.overcomeBlocks)],
    ['step', counted(facts.stepsDone)],
  ];
  const parts = counts
    .filter(([, count]) => count > 0)
    .map(([kind, count]) => ({ kind, count, stars: count * STARS[kind] }));
  const sum = parts.reduce((n, p) => n + p.stars, 0);
  return { total: Math.min(MAX_SESSION_STARS, sum), parts };
}
