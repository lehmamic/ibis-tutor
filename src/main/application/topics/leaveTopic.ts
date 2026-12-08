// leaveTopic.ts – A material left a topic (moved, corrected to another subject, withdrawn, rejected): the topic it
// left may go away now (TopicBook.leave). The one way for every caller; it runs inside the caller's unit of work.
// leavingJob: the job of the material, when its new state is saved only at the commit (a rejection).
import type { GoalBook } from "../../domain/goals/GoalBook.ts";
import type { LeaveOutcome, TopicBook } from "../../domain/topics/TopicBook.ts";
import type { ITopicContent } from "../abstractions/ITopicContent.ts";

export async function leaveTopic(
  content: ITopicContent,
  book: TopicBook,
  goals: () => Promise<GoalBook>,
  topicId: string | undefined,
  movedTo?: string,
  leavingJob?: string,
): Promise<LeaveOutcome> {
  const topic = book.leaving(topicId);
  if (!topic) return "stays";
  const isHere = (id: string | undefined) => book.sameAs(topic, id);
  if (await content.usesTopic(book.id, book.list(), isHere, leavingJob)) return "stays";
  return book.leave(topic, (await goals()).choosesTopic(isHere), movedTo);
}
