import { type LessonAdvice, lessonAdvice } from '../../domain/lessons/lessonAdvice.ts';
import type { LessonBook } from '../../domain/lessons/LessonBook.ts';
import { canonical } from '../../domain/topics/Topic.ts';
import type { TopicProps } from '../../domain/topics/types.ts';

type Blocks = readonly { label: string; stuck: boolean }[];

export function topicLesson(
  book: LessonBook,
  topics: readonly TopicProps[],
  topic: { id: string; practised: number },
  blocks: Blocks,
): LessonAdvice | null {
  const ofTopic = book.ofTopic((id) => canonical(topics, id)?.id === topic.id);
  return lessonAdvice(topic, blocks, ofTopic);
}
