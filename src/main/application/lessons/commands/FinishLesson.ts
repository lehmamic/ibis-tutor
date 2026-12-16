import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, requiredText } from '../../schemas.ts';
import type { LessonDeps } from '../LessonDeps.ts';

const schema = z.object({ kidId, lessonId: requiredText(40) });
type Input = z.output<typeof schema>;

export const FinishLessonCommand = defineCommand<boolean>()('FinishLesson', schema);

export class FinishLessonCommandHandler implements RequestHandler<Input, boolean> {
  private readonly deps: Pick<LessonDeps, 'lessons' | 'clock'>;

  constructor(deps: Pick<LessonDeps, 'lessons' | 'clock'>) {
    this.deps = deps;
  }

  async handle({ kidId, lessonId }: Input): Promise<boolean> {
    return (await this.deps.lessons.load(kidId)).finish(lessonId, this.deps.clock.now());
  }
}
