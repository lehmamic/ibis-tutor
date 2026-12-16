import type { MaterialApproved } from '../../../domain/material/events.ts';
import type { IDomainEventHandler } from '../../abstractions/IDomainEventHandler.ts';
import type { LessonDeps } from '../LessonDeps.ts';
import { writeAhead } from '../writeAhead.ts';

export class WriteLessonForNewMaterial implements IDomainEventHandler<MaterialApproved> {
  readonly type = 'MaterialApproved';
  private readonly deps: LessonDeps;

  constructor(deps: LessonDeps) {
    this.deps = deps;
  }

  async handle(kidId: string, event: MaterialApproved): Promise<void> {
    if (event.topicId) await writeAhead(this.deps, kidId, event.topicId, 'material');
  }
}
