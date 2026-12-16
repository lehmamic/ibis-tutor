import type { ReferenceUpdated } from '../../../domain/lessons/events.ts';
import type { IDomainEventHandler } from '../../abstractions/IDomainEventHandler.ts';
import type { LessonDeps } from '../LessonDeps.ts';
import { extendReference } from '../queueReference.ts';

// Why: lessons that got ready while a version was written are still missing on the sheet.
export class ExtendReferenceAfterUpdate implements IDomainEventHandler<ReferenceUpdated> {
  readonly type = 'ReferenceUpdated';
  private readonly deps: LessonDeps;

  constructor(deps: LessonDeps) {
    this.deps = deps;
  }

  async handle(kidId: string, event: ReferenceUpdated): Promise<void> {
    await extendReference(this.deps, kidId, event.topicId, 'update');
  }
}
