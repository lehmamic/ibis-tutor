import type { LessonStatusView } from '../../../shared/views/lessons.ts';
import { sameRequest } from '../../domain/lessons/LessonBook.ts';
import type { LessonRequest } from '../../domain/lessons/types.ts';
import type { JobNews } from '../../domain/material/events.ts';
import { MaterialJob } from '../../domain/material/MaterialJob.ts';
import type { Job } from '../../domain/material/types.ts';
import { RuleError } from '../../domain/RuleError.ts';
import type { LessonDeps } from './LessonDeps.ts';
import { lessonPlace, NO_SOURCE } from './lessonPlace.ts';

export const MAX_WAITING_LESSONS = 3;
const TITLE_LENGTH = 80;

export type QueuedLesson = { status: LessonStatusView; jobId?: string; lessonId?: string };

const sameJob = (job: Job, request: Omit<LessonRequest, 'reason'>) =>
  !!job.lesson && sameRequest(job.lesson.request, request);

export const BUSY = new RuleError(
  'Ibis schreibt zu diesem Thema schon eine Lektion.',
  'A lesson for this topic is being written. Wait until you hear that it is ready, then request the next one.',
);

export const TOO_MANY = new RuleError(
  'Zu diesem Thema warten schon Lektionen auf die Eltern.',
  'Lessons for this topic still wait for the parents. Wait for their decision before you request more.',
);

// Why these limits: a lesson costs a long Claude call, and the parents should not get more than they can look at.
export async function queueLesson(
  deps: LessonDeps,
  kidId: string,
  topicId: string,
  request: LessonRequest,
  news: JobNews,
): Promise<QueuedLesson> {
  const place = await lessonPlace(deps, kidId, topicId, true);
  if (!place.sources.length) throw NO_SOURCE;
  const ready = (await deps.lessons.read(kidId)).matching(place.onTopic, request);
  if (ready) return { status: 'ready', lessonId: ready.id };
  const open = place.jobs.filter((j) => j.status === 'running' || j.status === 'waiting');
  const same = open.find((j) => sameJob(j, request));
  if (same) return { status: same.status === 'running' ? 'writing' : 'waiting', jobId: same.id };
  if (open.some((j) => j.status === 'running')) throw BUSY;
  if (open.length >= MAX_WAITING_LESSONS) throw TOO_MANY;
  const job = MaterialJob.queue<Job>(
    kidId,
    {
      id: deps.jobs.nextId(),
      kind: 'lesson',
      file: '',
      subjectId: place.subject.id,
      subject: place.subject.name,
      topicId: place.topic.id,
      title: `Lektion: ${request.focus ?? request.objective}`.slice(0, TITLE_LENGTH),
      status: 'running',
      created: deps.clock.now(),
      lesson: { request },
    },
    news,
  );
  deps.jobs.add(job);
  return { status: 'writing', jobId: job.state.id };
}
