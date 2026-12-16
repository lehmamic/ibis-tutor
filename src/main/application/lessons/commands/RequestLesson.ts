import { z } from 'zod';

import { LESSON_LIMITS } from '../../../domain/lessons/cleanLesson.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { filledText, kidId, requiredText, token } from '../../schemas.ts';
import type { LessonDeps } from '../LessonDeps.ts';
import { type QueuedLesson, queueLesson } from '../queueLesson.ts';

export const requestLessonArgs = {
  topicId: requiredText(60),
  objective: requiredText(LESSON_LIMITS.objective),
  focus: filledText(LESSON_LIMITS.short),
  reason: requiredText(LESSON_LIMITS.short),
};

const schema = z.object({ kidId, token, ...requestLessonArgs });
type Input = z.output<typeof schema>;

export const RequestLessonCommand = defineCommand<QueuedLesson>()('RequestLesson', schema, {
  contentLock: () => true,
});

export class RequestLessonCommandHandler implements RequestHandler<Input, QueuedLesson> {
  private readonly deps: LessonDeps;

  constructor(deps: LessonDeps) {
    this.deps = deps;
  }

  handle({ kidId, topicId, objective, focus, reason }: Input): Promise<QueuedLesson> {
    return queueLesson(this.deps, kidId, topicId, { objective, ...(focus ? { focus } : {}), reason }, 'inbox');
  }
}
