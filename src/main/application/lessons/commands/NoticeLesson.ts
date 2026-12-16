import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { JOB_ID } from '../../jobs/jobSchemas.ts';
import { kidId } from '../../schemas.ts';
import type { LessonDeps } from '../LessonDeps.ts';

const schema = z.object({ kidId, jobId: JOB_ID });
type Input = z.output<typeof schema>;

export const NoticeLessonCommand = defineCommand<boolean>()('NoticeLesson', schema, { access: 'parents' });

export class NoticeLessonCommandHandler implements RequestHandler<Input, boolean> {
  private readonly deps: Pick<LessonDeps, 'jobs'>;

  constructor(deps: Pick<LessonDeps, 'jobs'>) {
    this.deps = deps;
  }

  async handle({ kidId, jobId }: Input): Promise<boolean> {
    const job = await this.deps.jobs.load(kidId, jobId);
    if (!job?.notice()) return false;
    await this.deps.jobs.save(job);
    return true;
  }
}
