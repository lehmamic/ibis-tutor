import type { LearningRecord } from '../../domain/records/types.ts';
import type { TopicProps } from '../../domain/topics/types.ts';
import type { ILearningRecordRepository } from '../abstractions/ILearningRecordRepository.ts';
import type { ISelfRatingRepository } from '../abstractions/ISelfRatingRepository.ts';
import type { RoundSource } from './nextRound.ts';
import { type BlockDeps, type BlockInput, loadTopicBlocks } from './topicBlocks.ts';

export type LearnerDeps = BlockDeps & {
  ratings: Pick<ISelfRatingRepository, 'read'>;
  records: Pick<ILearningRecordRepository, 'read'>;
};

type LearnerInput = Omit<BlockInput, 'sessions' | 'jobs' | 'topics'>;

export async function learnerFacts(
  deps: LearnerDeps,
  kidId: string,
  topics: readonly TopicProps[],
  input: LearnerInput,
): Promise<Required<Pick<RoundSource, 'known' | 'ratings' | 'blocks'>> & { records: LearningRecord[] }> {
  const [ratings, records, blocks] = await Promise.all([
    deps.ratings.read(kidId),
    deps.records.read(kidId),
    loadTopicBlocks(deps, kidId, { ...input, topics }),
  ]);
  return {
    known: records.priorKnowledgeItems(),
    ratings: ratings.all(topics),
    blocks,
    records: records.list({ activeOnly: true }),
  };
}
