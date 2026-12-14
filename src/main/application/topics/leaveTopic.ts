import type { ContentBook } from '../../domain/content/ContentBook.ts';
import type { GoalBook } from '../../domain/goals/GoalBook.ts';
import type { PracticeKind } from '../../domain/practice/types.ts';
import type { LeaveOutcome, TopicBook } from '../../domain/topics/TopicBook.ts';
import { sheetContent, sheetTopic } from '../../domain/worksheets/sheetTopic.ts';
import type { IContentRepository } from '../abstractions/IContentRepository.ts';
import type { IJobRepository } from '../abstractions/IJobRepository.ts';
import type { IRunningPractices } from '../abstractions/IRunningPractices.ts';
import type { IWorksheetRepository } from '../abstractions/IWorksheetRepository.ts';

export type TopicUse = {
  content: IContentRepository;
  jobs: Pick<IJobRepository, 'loadAll'>;
  worksheets: Pick<IWorksheetRepository, 'listOpen'>;
  practices: Pick<IRunningPractices, 'peek'>;
};

type IsHere = (topicId: string | undefined) => boolean;

const PRACTICE_KINDS: readonly PracticeKind[] = ['ibis', 'alone'];

// Why an open practice counts: it must find its topic again. Goals and steps do not: they are the kid's choice.
// Why the loaded jobs and sheets: a job this command rejected or moved must count with its new state.
async function usedBeyondContent(use: TopicUse, book: TopicBook, content: ContentBook, isHere: IsHere) {
  const kidId = book.id;
  const [practices, jobs, sheets] = await Promise.all([
    Promise.all(PRACTICE_KINDS.map((kind) => use.practices.peek(kidId, kind))),
    use.jobs.loadAll(kidId),
    use.worksheets.listOpen(kidId),
  ]);
  const topics = book.list();
  const now = sheetContent(content);
  return (
    practices.some((practice) => practice && !practice.isDone && practice.info.topicIds.some(isHere)) ||
    jobs.some(({ state }) => isHere(state.topicId) && state.status !== 'rejected' && state.status !== 'failed') ||
    sheets.some((sheet) => isHere(sheetTopic(topics, sheet, now)?.id))
  );
}

export async function leaveTopic(
  use: TopicUse,
  book: TopicBook,
  goals: () => Promise<GoalBook>,
  topicId: string | undefined,
  movedTo?: string,
): Promise<LeaveOutcome> {
  const topic = book.leaving(topicId);
  if (!topic) return 'stays';
  const isHere = (id: string | undefined) => book.sameAs(topic, id);
  const content = await use.content.load(book.id);
  if (content.usesTopic(isHere)) return 'stays';
  if (await usedBeyondContent(use, book, content, isHere)) return 'stays';
  return book.leave(topic, (await goals()).choosesTopic(isHere), movedTo);
}
