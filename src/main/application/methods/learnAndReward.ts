import type { SessionTask } from '../../domain/kids/types.ts';
import type { LearningFacts } from '../../domain/progress/Progress.ts';
import { type Reward, rewardOf } from '../../domain/progress/rewards.ts';
import type { IJobRepository } from '../abstractions/IJobRepository.ts';
import type { IProgressRepository } from '../abstractions/IProgressRepository.ts';
import type { ISessionRepository } from '../abstractions/ISessionRepository.ts';
import type { ISubjectRepository } from '../abstractions/ISubjectRepository.ts';
import type { LearningContent } from './learningItems.ts';
import { recordAnswers, type RecordDeps } from './recordAnswers.ts';
import { BLOCK_HISTORY_SESSIONS, type TopicBlocks, topicBlocks } from './topicBlocks.ts';

export type RewardDeps = RecordDeps & {
  sessions: Pick<ISessionRepository, 'recent'>;
  progress: Pick<IProgressRepository, 'load'>;
  subjects: Pick<ISubjectRepository, 'read'>;
  jobs: Pick<IJobRepository, 'readAll'>;
};

export type LearnedRound = {
  tasks: readonly SessionTask[];
  session: string | undefined;
  subject: string;
  date: string;
  firstTry: number;
  secondTry: number;
  stepsDone: number;
  stored?: boolean;
};

export const overcomeKey = (topicId: string, label: string): string => `${topicId}:${label}`;

export const clearedBlockKeys = (blocks: TopicBlocks): string[] =>
  [...blocks].flatMap(([topicId, history]) => history.cleared.map((b) => overcomeKey(topicId, b.label)));

export async function learnAndReward(
  deps: RewardDeps,
  kidId: string,
  content: Omit<LearningContent, 'subjects'>,
  round: LearnedRound,
): Promise<{ reward: Reward; facts: LearningFacts }> {
  const subjects = await deps.subjects.read(kidId);
  const { tasks, words } = content;
  const learned = { tasks, words, subjects: subjects.list() };
  const progress = await recordAnswers(deps, kidId, learned, round.tasks, round.session);
  const [profile, book, earlier, jobs] = await Promise.all([
    deps.progress.load(kidId),
    deps.topics.read(kidId),
    deps.sessions.recent(kidId, BLOCK_HISTORY_SESSIONS),
    deps.jobs.readAll(kidId),
  ]);
  const current = { subject: round.subject, date: round.date, tasks: [...round.tasks] };
  const sessions = round.stored ? earlier : [...earlier, current];
  const blocks = topicBlocks({ topics: book.list(), content, subjects: subjects.list(), sessions, jobs });
  const overcome = profile.overcome(clearedBlockKeys(blocks));
  const secured = profile.firstSecured(progress.securedTopicIds);
  const reward = rewardOf({ ...round, progress, securedTopics: secured.length, overcomeBlocks: overcome.length });
  return {
    reward,
    facts: { secureWords: progress.secureWords, securedTopics: secured, overcomeBlocks: overcome },
  };
}
