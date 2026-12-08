// JsonTopicRepository.ts – The kid's topics in topics.json, written atomically (storage.ts).
import { readKidFile, writeKidFile } from "../../storage.ts";
import type { TopicFiles } from "../../domain/topics/TopicBook.ts";
import { TopicBookSessions } from "./TopicBookSessions.ts";

export class JsonTopicRepository extends TopicBookSessions {
  protected async readFiles(kidId: string): Promise<TopicFiles> {
    return { topics: await readKidFile(kidId, "topics.json", []) };
  }

  protected writeFile(kidId: string, _name: "topics", content: TopicFiles["topics"]): Promise<void> {
    return writeKidFile(kidId, "topics.json", content);
  }
}
