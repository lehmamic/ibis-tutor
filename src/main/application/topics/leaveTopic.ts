import type { GoalBook } from '../../domain/goals/GoalBook.ts';
import type { LeaveOutcome, TopicBook } from '../../domain/topics/TopicBook.ts';
import type { ITopicContent } from '../abstractions/ITopicContent.ts';

export async function leaveTopic(
  content: ITopicContent,
  book: TopicBook,
  goals: () => Promise<GoalBook>,
  topicId: string | undefined,
  movedTo?: string,
  leavingJob?: string,
): Promise<LeaveOutcome> {
  const topic = book.leaving(topicId);
  if (!topic) return 'stays';
  const isHere = (id: string | undefined) => book.sameAs(topic, id);
  if (await content.usesTopic(book.id, book.list(), isHere, leavingJob)) return 'stays';
  return book.leave(topic, (await goals()).choosesTopic(isHere), movedTo);
}
