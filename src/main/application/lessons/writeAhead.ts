import type { LessonRequest } from '../../domain/lessons/types.ts';
import { simplify } from '../../domain/practice/checkAnswer.ts';
import type { LessonDeps } from './LessonDeps.ts';
import { type LessonPlace, lessonPlace } from './lessonPlace.ts';
import { queueLesson } from './queueLesson.ts';

export type AheadReason = 'material' | 'block';

const REASONS: Record<AheadReason, string> = {
  material: 'Neues Material zu diesem Thema ist freigegeben.',
  block: 'Ein Stolperstein ist entstanden.',
};

type Asked = Pick<LessonRequest, 'objective' | 'focus'>;

// Why every job and every lesson, whatever its status: a request asked once (failed, rejected or withdrawn)
// is not asked again on its own; Ibis can still ask with request_lesson.
async function askedOnTopic(deps: LessonDeps, kidId: string, place: LessonPlace): Promise<Asked[]> {
  const lessons = (await deps.lessons.read(kidId)).list().filter((l) => place.onTopic(l.topicId));
  const jobs = place.jobs.flatMap((j) => (j.lesson ? [j.lesson.request] : []));
  return [...lessons, ...jobs];
}

// Why no lesson without an objective: a lesson names its learning goal, and the app does not invent one.
function nextObjective(objectives: readonly string[], asked: readonly Asked[], focus?: string): string | undefined {
  const sameFocus = asked.filter((l) => simplify(l.focus ?? '') === simplify(focus ?? ''));
  if (focus) return sameFocus.length ? undefined : objectives[0];
  const covered = new Set(sameFocus.map((l) => simplify(l.objective)));
  return objectives.find((o) => !covered.has(simplify(o)));
}

// Why the app and not Ibis: Ibis may forget, and the kid should rarely wait for a lesson.
// Why every error is caught: writing ahead is best effort and must never fail the command that raised the event.
export async function writeAhead(
  deps: LessonDeps,
  kidId: string,
  topicId: string,
  why: AheadReason,
  focus?: string,
): Promise<boolean> {
  try {
    const place = await lessonPlace(deps, kidId, topicId, true);
    if (!place.sources.length) return false;
    const objective = nextObjective(place.topic.objectives ?? [], await askedOnTopic(deps, kidId, place), focus);
    if (!objective) return false;
    const queued = await queueLesson(
      deps,
      kidId,
      place.topic.id,
      { objective, ...(focus ? { focus } : {}), reason: REASONS[why] },
      'inbox',
    );
    deps.logger.info('jobs', 'lesson.writtenAhead', { kid: kidId, correlationId: queued.jobId, why });
    return queued.status === 'writing';
  } catch (e) {
    deps.logger.warn('jobs', 'lesson.notWrittenAhead', { kid: kidId, why }, e);
    return false;
  }
}
