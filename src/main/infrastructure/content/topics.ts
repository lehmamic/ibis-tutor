import type { Topic } from '../../../shared/views/topics.ts';
import { scopeText } from '../../../shared/views/topics.ts';
import { cleanName, DEFAULT_TOPIC, TOPIC_GONE } from '../../domain/topics/Topic.ts';
import { TopicBook } from '../../domain/topics/TopicBook.ts';
import { readKidFile } from '../persistence/storage.ts';

export { DEFAULT_TOPIC };
export const GONE = TOPIC_GONE;
export const cleanTopicName = cleanName;

export const readTopics = (kidId: string): Promise<Topic[]> => readKidFile(kidId, 'topics.json', []);

export const findTopic = async (kidId: string, id: string | undefined): Promise<Topic | undefined> => {
  const topic = TopicBook.restore(kidId, await readTopics(kidId)).canonical(id);
  return topic && { ...topic.state };
};

export { scopeText };
