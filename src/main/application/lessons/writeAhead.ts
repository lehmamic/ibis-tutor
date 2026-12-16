import { simplify } from '../../domain/practice/checkAnswer.ts';
import { RuleError } from '../../domain/RuleError.ts';
import type { LessonDeps } from './LessonDeps.ts';
import { lessonPlace } from './lessonPlace.ts';
import { queueLesson } from './queueLesson.ts';

export type AheadReason = 'material' | 'block';

const REASONS: Record<AheadReason, string> = {
  material: 'Neues Material zu diesem Thema ist freigegeben.',
  block: 'Ein Stolperstein ist entstanden.',
};

// Why the app and not Ibis: Ibis may forget, and the kid should rarely wait for a lesson.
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
    const lessons = (await deps.lessons.read(kidId)).list().filter((l) => place.onTopic(l.topicId));
    const asked = [...lessons, ...place.jobs.flatMap((j) => (j.lesson ? [j.lesson.request] : []))];
    if (focus ? asked.some((l) => simplify(l.focus ?? '') === simplify(focus)) : asked.length) return false;
    const covered = new Set(asked.map((l) => simplify(l.objective)));
    // Why no lesson without an objective: a lesson names its learning goal, and the app does not invent one.
    const objective = place.topic.objectives?.find((o) => !covered.has(simplify(o)));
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
    if (!(e instanceof RuleError)) throw e;
    deps.logger.warn('jobs', 'lesson.notWrittenAhead', { kid: kidId, why }, e);
    return false;
  }
}
