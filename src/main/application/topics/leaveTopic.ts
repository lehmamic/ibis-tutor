import type { GoalBook } from '../../domain/goals/GoalBook.ts';
import type { LeaveOutcome, TopicBook } from '../../domain/topics/TopicBook.ts';
import type { IContentRepository } from '../abstractions/IContentRepository.ts';
import type { ITopicUsage } from '../abstractions/ITopicUsage.ts';

export type TopicUse = { content: IContentRepository; usage: ITopicUsage };

export async function leaveTopic(
  use: TopicUse,
  book: TopicBook,
  goals: () => Promise<GoalBook>,
  topicId: string | undefined,
  movedTo?: string,
  leavingJob?: string,
): Promise<LeaveOutcome> {
  const topic = book.leaving(topicId);
  if (!topic) return 'stays';
  const isHere = (id: string | undefined) => book.sameAs(topic, id);
  const content = await use.content.load(book.id);
  if (content.usesTopic(isHere)) return 'stays';
  if (await use.usage.usesTopic(book.id, book.list(), content.tasks, isHere, leavingJob)) return 'stays';
  return book.leave(topic, (await goals()).choosesTopic(isHere), movedTo);
}
