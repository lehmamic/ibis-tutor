import type { TopicProps } from '../../domain/topics/types.ts';
import type { ILearningRecordRepository } from '../abstractions/ILearningRecordRepository.ts';
import type { ISelfRatingRepository } from '../abstractions/ISelfRatingRepository.ts';
import type { RoundSource } from './nextRound.ts';

export type LearnerDeps = {
  ratings: Pick<ISelfRatingRepository, 'read'>;
  records: Pick<ILearningRecordRepository, 'read'>;
};

export async function learnerFacts(
  deps: LearnerDeps,
  kidId: string,
  topics: readonly TopicProps[],
): Promise<Required<Pick<RoundSource, 'known' | 'ratings'>>> {
  const [ratings, records] = await Promise.all([deps.ratings.read(kidId), deps.records.read(kidId)]);
  return { known: records.priorKnowledgeItems(), ratings: ratings.all(topics) };
}
