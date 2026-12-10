import type { ContentBook } from '../../domain/content/ContentBook.ts';
import type { IUnitOfWorkParticipant } from './IUnitOfWork.ts';

// Why: content commits after the topics and before the jobs, so an approved job never exists without its words and
// tasks, and they never point to a topic that is not saved.
export interface IContentRepository extends IUnitOfWorkParticipant {
  load(kidId: string): Promise<ContentBook>;
  read(kidId: string): Promise<ContentBook>;
}
