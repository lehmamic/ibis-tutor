// ITopicRepository.ts – The topics of a kid, as one TopicBook.
import type { TopicBook } from "../../domain/topics/TopicBook.ts";
import type { IUnitOfWorkParticipant } from "./IUnitOfWork.ts";

export interface ITopicRepository extends IUnitOfWorkParticipant {
  // For a command, inside its unit of work: the same book every time, saved when the command succeeds.
  load(kidId: string): Promise<TopicBook>;
  // For a query: a fresh copy, never saved.
  read(kidId: string): Promise<TopicBook>;
}
