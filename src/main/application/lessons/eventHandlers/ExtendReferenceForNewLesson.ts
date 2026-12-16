import type { LessonReady } from '../../../domain/lessons/events.ts';
import type { IDomainEventHandler } from '../../abstractions/IDomainEventHandler.ts';
import type { LessonDeps } from '../LessonDeps.ts';
import { extendReference } from '../queueReference.ts';

export class ExtendReferenceForNewLesson implements IDomainEventHandler<LessonReady> {
  readonly type = 'LessonReady';
  private readonly deps: LessonDeps;

  constructor(deps: LessonDeps) {
    this.deps = deps;
  }

  async handle(kidId: string, event: LessonReady): Promise<void> {
    await extendReference(this.deps, kidId, event.topicId, 'lesson');
  }
}
