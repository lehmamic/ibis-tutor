// ITopicCatalog.ts – The topics of a kid's subjects, as far as goals need them.
import type { Topic } from "../../../shared/types.ts";

export interface ITopicCatalog {
  // All topics, merged ones included (a merged id leads to the topic that took over).
  list(kidId: string): Promise<Topic[]>;
  // The live topic with this name in the subject, or a new one owned by the kid. Needs the content lock.
  findOrMake(kidId: string, subjectId: string, name: string): Promise<Topic>;
}
