import { addDays } from '../../../shared/contracts/dates.ts';
import type { LearningRecord } from '../../domain/records/types.ts';
import type { TopicProps } from '../../domain/topics/types.ts';
import { DIFFICULTY_WISH_DAYS, difficultyWishes, unfitItems } from '../../domain/workspace/difficultyWish.ts';
import type { IClock } from '../abstractions/IClock.ts';
import type { ILearningRecordRepository } from '../abstractions/ILearningRecordRepository.ts';
import type { INoteRepository } from '../abstractions/INoteRepository.ts';
import type { ISelfRatingRepository } from '../abstractions/ISelfRatingRepository.ts';
import type { RoundSource } from './nextRound.ts';
import { type BlockDeps, type BlockInput, loadTopicBlocks } from './topicBlocks.ts';

export type LearnerDeps = BlockDeps & {
  ratings: Pick<ISelfRatingRepository, 'read'>;
  records: Pick<ILearningRecordRepository, 'read'>;
  notes: Pick<INoteRepository, 'read'>;
  clock: Pick<IClock, 'today'>;
};

type Content = BlockInput['content'];
type LearnerInput = Omit<BlockInput, 'sessions' | 'jobs' | 'topics' | 'content'> & {
  content: Pick<Content, 'words'> & { tasks: readonly (Content['tasks'][number] & { level?: number })[] };
};

export async function learnerFacts(
  deps: LearnerDeps,
  kidId: string,
  topics: readonly TopicProps[],
  input: LearnerInput,
): Promise<Required<Pick<RoundSource, 'known' | 'ratings' | 'blocks' | 'unfit'>> & { records: LearningRecord[] }> {
  const [ratings, records, blocks, notes] = await Promise.all([
    deps.ratings.read(kidId),
    deps.records.read(kidId),
    loadTopicBlocks(deps, kidId, { ...input, topics }),
    deps.notes.read(kidId),
  ]);
  const wishes = difficultyWishes(notes.list(), topics, addDays(deps.clock.today(), -DIFFICULTY_WISH_DAYS));
  return {
    known: records.priorKnowledgeItems(),
    ratings: ratings.all(topics),
    blocks,
    unfit: unfitItems(input.content.tasks, topics, wishes),
    records: records.list({ activeOnly: true }),
  };
}
