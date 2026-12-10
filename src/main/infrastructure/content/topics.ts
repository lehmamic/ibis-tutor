// topics.ts – Reading the topics for the code that reads files directly (infrastructure/ibis, the job runner). Every
// change goes through a command (TopicBook in the unit of work).
import { readKidFile } from "../persistence/storage.ts";
import { scopeText } from "../../../shared/views/topics.ts";
import type { Topic } from "../../../shared/views/topics.ts";
import { TopicBook } from "../../domain/topics/TopicBook.ts";
import { DEFAULT_TOPIC, TOPIC_GONE, cleanName } from "../../domain/topics/Topic.ts";

export { DEFAULT_TOPIC };
export const GONE = TOPIC_GONE;
export const cleanTopicName = cleanName;

// All topics, merged ones included (readKidFile leaves out broken entries, see shared/normalize.ts).
export const readTopics = (kidId: string): Promise<Topic[]> => readKidFile(kidId, "topics.json", []);

// The live topic an id stands for (following merges).
export const findTopic = async (kidId: string, id: string | undefined): Promise<Topic | undefined> => {
  const topic = TopicBook.restore(kidId, await readTopics(kidId)).canonical(id);
  return topic && { ...topic.state };
};

export { scopeText };
