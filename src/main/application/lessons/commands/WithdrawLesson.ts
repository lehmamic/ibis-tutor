import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, requiredText } from '../../schemas.ts';
import type { LessonDeps } from '../LessonDeps.ts';

const schema = z.object({ kidId, lessonId: requiredText(40) });
type Input = z.output<typeof schema>;

export const WithdrawLessonCommand = defineCommand<boolean>()('WithdrawLesson', schema, { access: 'parents' });

// Why the job too: a withdrawn lesson needs no more notice in the parents' inbox.
export class WithdrawLessonCommandHandler implements RequestHandler<Input, boolean> {
  private readonly deps: Pick<LessonDeps, 'lessons' | 'jobs'>;

  constructor(deps: Pick<LessonDeps, 'lessons' | 'jobs'>) {
    this.deps = deps;
  }

  async handle({ kidId, lessonId }: Input): Promise<boolean> {
    const book = await this.deps.lessons.load(kidId);
    const lesson = book.find(lessonId);
    if (!lesson || !book.withdraw(lessonId)) return false;
    const job = await this.deps.jobs.load(kidId, lesson.jobId);
    if (job?.notice()) await this.deps.jobs.save(job);
    return true;
  }
}
