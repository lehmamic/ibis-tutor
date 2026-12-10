import { DEFAULT_TOPIC, TOPIC_GONE } from '../../domain/topics/Topic.ts';
import { TopicBook } from '../../domain/topics/TopicBook.ts';
import type { TopicProps } from '../../domain/topics/types.ts';
import { readKidFile } from '../persistence/storage.ts';

export { DEFAULT_TOPIC };
export const GONE = TOPIC_GONE;

export const readTopics = (kidId: string): Promise<TopicProps[]> => readKidFile(kidId, 'topics.json', []);

export const findTopic = async (kidId: string, id: string | undefined): Promise<TopicProps | undefined> => {
  const topic = TopicBook.restore(kidId, await readTopics(kidId)).canonical(id);
  return topic && { ...topic.state };
};
