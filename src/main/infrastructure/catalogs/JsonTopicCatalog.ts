// JsonTopicCatalog.ts – The kid's topics (topics.json) through topics.ts.
import { findOrMakeTopic, readTopics } from "../../topics.ts";
import type { ITopicCatalog } from "../../application/abstractions/ITopicCatalog.ts";
import type { Topic } from "../../../shared/types.ts";

export class JsonTopicCatalog implements ITopicCatalog {
  list(kidId: string): Promise<Topic[]> {
    return readTopics(kidId);
  }

  findOrMake(kidId: string, subjectId: string, name: string): Promise<Topic> {
    return findOrMakeTopic(kidId, subjectId, name);
  }
}
