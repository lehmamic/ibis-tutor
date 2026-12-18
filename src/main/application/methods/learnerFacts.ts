import { addDays } from '../../../shared/contracts/dates.ts';
import type { Task } from '../../domain/content/types.ts';
import { openHomework, repeatsHomework } from '../../domain/material/homework.ts';
import type { LearningRecord } from '../../domain/records/types.ts';
import type { TopicProps } from '../../domain/topics/types.ts';
import { DIFFICULTY_WISH_DAYS, difficultyWishes, unfitItems } from '../../domain/workspace/difficultyWish.ts';
import type { IClock } from '../abstractions/IClock.ts';
import type { ILearningRecordRepository } from '../abstractions/ILearningRecordRepository.ts';
import type { INoteRepository } from '../abstractions/INoteRepository.ts';
import type { ISelfRatingRepository } from '../abstractions/ISelfRatingRepository.ts';
import { homeworkSince } from './homeworkNow.ts';
import type { RoundSource } from './nextRound.ts';
import { BLOCK_HISTORY_SESSIONS, type BlockDeps, type BlockInput, topicBlocks } from './topicBlocks.ts';

export type LearnerDeps = BlockDeps & {
  ratings: Pick<ISelfRatingRepository, 'read'>;
  records: Pick<ILearningRecordRepository, 'read'>;
  notes: Pick<INoteRepository, 'read'>;
  clock: Pick<IClock, 'today'>;
};

type Content = BlockInput['content'];
type LearnerInput = Omit<BlockInput, 'sessions' | 'jobs' | 'topics' | 'content'> & {
  content: Pick<Content, 'words'> & {
    tasks: readonly (Content['tasks'][number] & { level?: number } & Partial<Pick<Task, 'question'>>)[];
  };
};

export async function learnerFacts(
  deps: LearnerDeps,
  kidId: string,
  topics: readonly TopicProps[],
  input: LearnerInput,
): Promise<
  Required<Pick<RoundSource, 'known' | 'ratings' | 'blocks' | 'unfit' | 'withheld'>> & { records: LearningRecord[] }
> {
  const [ratings, records, sessions, jobs, notes] = await Promise.all([
    deps.ratings.read(kidId),
    deps.records.read(kidId),
    deps.sessions.recent(kidId, BLOCK_HISTORY_SESSIONS),
    deps.jobs.readAll(kidId),
    deps.notes.read(kidId),
  ]);
  const homework = openHomework(jobs, homeworkSince(deps.clock.today()));
  const wishes = difficultyWishes(notes.list(), topics, addDays(deps.clock.today(), -DIFFICULTY_WISH_DAYS));
  return {
    known: records.priorKnowledgeItems(),
    ratings: ratings.all(topics),
    blocks: topicBlocks({ ...input, topics, sessions, jobs }),
    unfit: unfitItems(input.content.tasks, topics, wishes),
    withheld: new Set(
      input.content.tasks.filter((t) => t.question && repeatsHomework(t.question, homework)).map((t) => t.id),
    ),
    records: records.list({ activeOnly: true }),
  };
}
