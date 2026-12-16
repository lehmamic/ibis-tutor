import { z } from 'zod';

import { cleanLesson } from '../../../domain/lessons/cleanLesson.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { JOB_ID } from '../../jobs/jobSchemas.ts';
import { kidId } from '../../schemas.ts';
import { lessonContext } from '../lessonContext.ts';
import type { LessonDeps } from '../LessonDeps.ts';
import { lessonPlace } from '../lessonPlace.ts';

const schema = z.object({ kidId, jobId: JOB_ID, answer: z.record(z.string(), z.unknown()) });
type Input = z.output<typeof schema>;

export const RecordLessonDraftCommand = defineCommand<boolean>()('RecordLessonDraft', schema, {
  contentLock: () => true,
});

export class RecordLessonDraftCommandHandler implements RequestHandler<Input, boolean> {
  private readonly deps: LessonDeps;

  constructor(deps: LessonDeps) {
    this.deps = deps;
  }

  async handle({ kidId, jobId, answer }: Input): Promise<boolean> {
    const job = await this.deps.jobs.load(kidId, jobId);
    if (!job?.isRunning || job.kind !== 'lesson') return false;
    const place = await lessonPlace(this.deps, kidId, job.state.topicId, true);
    const draft = cleanLesson(answer, await lessonContext(this.deps, kidId, place));
    if (draft.missing.length)
      this.deps.logger.info('jobs', 'lesson.missingBlock', {
        kid: kidId,
        correlationId: jobId,
        count: draft.missing.length,
      });
    if (draft.dropped)
      this.deps.logger.info('jobs', 'lesson.blocksDropped', { kid: kidId, correlationId: jobId, count: draft.dropped });
    job.lessonDrafted(draft, this.deps.clock.now());
    await this.deps.jobs.save(job);
    return true;
  }
}
