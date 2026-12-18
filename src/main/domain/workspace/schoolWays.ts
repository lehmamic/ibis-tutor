import { baseItemId } from '../methods/stumblingBlocks.ts';
import { canonical } from '../topics/Topic.ts';
import type { Note } from './types.ts';

export const SCHOOL_WAYS_MAX = 10;

export type SchoolWay = { topicId?: string; topic?: string; way: string; question?: string };

type TopicLike = { id: string; name: string; subject: string; mergedInto?: string };

const newestFirst = (notes: readonly Note[]): Note[] =>
  [...notes].reverse().sort((a, b) => b.updated.localeCompare(a.updated));

const otherWays = (notes: readonly Note[]): Note[] =>
  newestFirst(notes.filter((n) => n.feedback?.reason === 'otherWay'));

// Why a way without a known topic counts for the whole subject: a mixed sheet has none, and a lost way helps nobody.
export function schoolWays(
  notes: readonly Note[],
  topics: readonly TopicLike[],
  place: { subjectId?: string; topicId?: string },
): SchoolWay[] {
  const topicId = canonical(topics, place.topicId)?.id;
  return otherWays(notes)
    .filter((n) => !place.subjectId || !n.subject || n.subject === place.subjectId)
    .map((note) => ({ note, topic: canonical(topics, note.topicId) }))
    .filter(({ topic }) => !topicId || !topic || topic.id === topicId)
    .slice(0, SCHOOL_WAYS_MAX)
    .map(({ note, topic }) => ({
      ...(topic ? { topicId: topic.id, topic: topic.name } : {}),
      way: note.text,
      ...(note.feedback?.question ? { question: note.feedback.question } : {}),
    }));
}

export type SchoolWayOf = (taskId: string) => string | undefined;

export const NO_SCHOOL_WAY: SchoolWayOf = () => undefined;

export function schoolWayOf(notes: readonly Note[]): SchoolWayOf {
  const byTask = new Map<string, string>();
  for (const { feedback, text } of otherWays(notes))
    if (feedback?.taskId && !byTask.has(feedback.taskId)) byTask.set(feedback.taskId, text);
  return (taskId) => byTask.get(baseItemId(taskId));
}

export const schoolWayPhotos = (notes: readonly Note[], topics: readonly TopicLike[], topicId: string): string[] =>
  otherWays(notes).flatMap((n) =>
    n.feedback?.photo && canonical(topics, n.topicId)?.id === topicId ? [n.feedback.photo] : [],
  );
