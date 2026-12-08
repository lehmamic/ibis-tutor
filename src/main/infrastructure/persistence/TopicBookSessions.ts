// TopicBookSessions.ts – The unit of work part of a topic repository (AggregateSessions). Where the file lives is
// up to the subclass.
import type { ITopicRepository } from "../../application/abstractions/ITopicRepository.ts";
import { TopicBook, type TopicFiles } from "../../domain/topics/TopicBook.ts";
import { AggregateSessions } from "./AggregateSessions.ts";

export abstract class TopicBookSessions extends AggregateSessions<TopicFiles, TopicBook> implements ITopicRepository {
  protected readonly fileNames: readonly "topics"[] = ["topics"];

  protected restore(kidId: string, files: TopicFiles): TopicBook {
    return TopicBook.restore(kidId, files.topics);
  }
}
