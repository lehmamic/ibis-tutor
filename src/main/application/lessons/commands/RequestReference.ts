import { z } from 'zod';

import { REFERENCE_LIMITS } from '../../../domain/lessons/cleanReference.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { filledText, kidId, requiredText, token } from '../../schemas.ts';
import type { LessonDeps } from '../LessonDeps.ts';
import { type QueuedReference, queueReference } from '../queueReference.ts';

export const requestReferenceArgs = {
  topicId: requiredText(60),
  reason: requiredText(REFERENCE_LIMITS.short),
  focus: filledText(REFERENCE_LIMITS.short),
};

const schema = z.object({ kidId, token, ...requestReferenceArgs });
type Input = z.output<typeof schema>;

export const RequestReferenceCommand = defineCommand<QueuedReference>()('RequestReference', schema, {
  contentLock: () => true,
});

export class RequestReferenceCommandHandler implements RequestHandler<Input, QueuedReference> {
  private readonly deps: LessonDeps;

  constructor(deps: LessonDeps) {
    this.deps = deps;
  }

  handle({ kidId, topicId, reason, focus }: Input): Promise<QueuedReference> {
    return queueReference(this.deps, kidId, topicId, { reason, ...(focus ? { focus } : {}) }, 'inbox');
  }
}
