import type { SessionTask } from '../../domain/kids/types.ts';
import type { LearningFacts } from '../../domain/progress/Progress.ts';
import { type Reward, rewardOf } from '../../domain/progress/rewards.ts';
import { overcomeBlocks } from '../../domain/progress/stumblingBlocks.ts';
import type { IProgressRepository } from '../abstractions/IProgressRepository.ts';
import type { ISessionRepository } from '../abstractions/ISessionRepository.ts';
import type { LearningContent } from './learningItems.ts';
import { recordAnswers, type RecordDeps } from './recordAnswers.ts';

export const BLOCK_SESSIONS = 200;

export type RewardDeps = RecordDeps & {
  sessions: Pick<ISessionRepository, 'recent'>;
  progress: Pick<IProgressRepository, 'load'>;
};

export type LearnedRound = {
  tasks: readonly SessionTask[];
  session: string | undefined;
  firstTry: number;
  secondTry: number;
  stepsDone: number;
  stored?: boolean;
};

export async function learnAndReward(
  deps: RewardDeps,
  kidId: string,
  content: LearningContent,
  round: LearnedRound,
): Promise<{ reward: Reward; facts: LearningFacts }> {
  const progress = await recordAnswers(deps, kidId, content, round.tasks, round.session);
  const [learning, profile, earlier] = await Promise.all([
    deps.learning.load(kidId),
    deps.progress.load(kidId),
    deps.sessions.recent(kidId, BLOCK_SESSIONS),
  ]);
  const states = learning.states;
  const sessions = round.stored ? earlier : [...earlier, { tasks: [...round.tasks] }];
  const blocks = profile.overcome(overcomeBlocks(sessions, (id) => states[id]?.box));
  const secured = profile.firstSecured(progress.securedTopicIds);
  const reward = rewardOf({ ...round, progress, securedTopics: secured.length, overcomeBlocks: blocks.length });
  return {
    reward,
    facts: { secureWords: progress.secureWords, securedTopics: secured, overcomeBlocks: blocks },
  };
}
