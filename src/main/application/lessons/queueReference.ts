import type { LessonStatusView } from '../../../shared/views/lessons.ts';
import type { ReferenceRequest } from '../../domain/lessons/types.ts';
import type { JobNews } from '../../domain/material/events.ts';
import { MaterialJob } from '../../domain/material/MaterialJob.ts';
import type { Job } from '../../domain/material/types.ts';
import type { LessonDeps } from './LessonDeps.ts';
import { type LessonPlace, lessonPlace, NO_SOURCE } from './lessonPlace.ts';

const TITLE_LENGTH = 80;

export type QueuedReference = { status: LessonStatusView; jobId?: string };

export type ExtendReason = 'lesson' | 'update';

const REASONS: Record<ExtendReason, string> = {
  lesson: 'Eine neue Lektion ist fertig; ihr Wichtigstes gehört auf den Spickzettel.',
  update: 'Weitere fertige Lektionen fehlen noch auf dem Spickzettel.',
};

const isOpen = (job: Job) => job.status === 'running' || job.status === 'waiting';

// Why `current`: the lesson or version that raised the event is not saved yet, but the queue must already count it.
export async function uncoveredLessons(deps: LessonDeps, kidId: string, place: LessonPlace): Promise<string[]> {
  const [lessons, sheets] = await Promise.all([deps.lessons.current(kidId), deps.references.current(kidId)]);
  const covered = sheets.covered(place.onTopic);
  return lessons
    .ofTopic(place.onTopic)
    .filter((l) => !covered.has(l.id))
    .map((l) => l.id);
}

// Why one open job per topic: a sheet grows version by version; lessons that get ready meanwhile go into the next one.
export async function queueReference(
  deps: LessonDeps,
  kidId: string,
  topicId: string,
  request: ReferenceRequest,
  news: JobNews,
): Promise<QueuedReference> {
  const place = await lessonPlace(deps, kidId, topicId, true);
  if (!place.sources.length) throw NO_SOURCE;
  const open = place.references.find(isOpen);
  if (open) return { status: open.status === 'running' ? 'writing' : 'waiting', jobId: open.id };
  const withdrawn = (await deps.references.current(kidId)).ofTopic(place.onTopic)?.status === 'withdrawn';
  const lessonIds = await uncoveredLessons(deps, kidId, place);
  const job = MaterialJob.queue<Job>(
    kidId,
    {
      id: deps.jobs.nextId(),
      kind: 'reference',
      file: '',
      subjectId: place.subject.id,
      subject: place.subject.name,
      topicId: place.topic.id,
      title: `Spickzettel: ${place.topic.name}`.slice(0, TITLE_LENGTH),
      status: 'running',
      created: deps.clock.now(),
      reference: { request, lessonIds, ...(withdrawn ? { restart: true as const } : {}) },
    },
    news,
  );
  deps.jobs.add(job);
  return { status: 'writing', jobId: job.state.id };
}

// Why not for a withdrawn sheet: the parents took it back, so only Ibis' explicit request_reference brings it again.
// Why every error is caught: extending is best effort and must never fail the command that raised the event.
export async function extendReference(
  deps: LessonDeps,
  kidId: string,
  topicId: string,
  why: ExtendReason,
): Promise<boolean> {
  try {
    const place = await lessonPlace(deps, kidId, topicId, true);
    if (!place.sources.length || place.references.some(isOpen)) return false;
    if ((await deps.references.current(kidId)).ofTopic(place.onTopic)?.status === 'withdrawn') return false;
    if (!(await uncoveredLessons(deps, kidId, place)).length) return false;
    const queued = await queueReference(deps, kidId, place.topic.id, { reason: REASONS[why] }, 'inbox');
    deps.logger.info('jobs', 'reference.extended', { kid: kidId, correlationId: queued.jobId, why });
    return true;
  } catch (e) {
    deps.logger.warn('jobs', 'reference.notExtended', { kid: kidId, why }, e);
    return false;
  }
}
