import type { TopicBook } from '../../domain/topics/TopicBook.ts';
import type { IUnitOfWorkParticipant } from './IUnitOfWork.ts';

export interface ITopicRepository extends IUnitOfWorkParticipant {
  load(kidId: string): Promise<TopicBook>;
  read(kidId: string): Promise<TopicBook>;
  current(kidId: string): Promise<TopicBook>;
}
