import type { LessonWithdrawn } from '../../../domain/lessons/events.ts';
import type { IDomainEventHandler } from '../../abstractions/IDomainEventHandler.ts';
import type { LessonDeps } from '../LessonDeps.ts';

// Why: the sheet holds a copy of the lesson's rules and examples, so a withdrawn lesson must not stay on it.
export class WithdrawReferenceOfLesson implements IDomainEventHandler<LessonWithdrawn> {
  readonly type = 'LessonWithdrawn';
  private readonly deps: Pick<LessonDeps, 'references'>;

  constructor(deps: Pick<LessonDeps, 'references'>) {
    this.deps = deps;
  }

  async handle(kidId: string, event: LessonWithdrawn): Promise<void> {
    (await this.deps.references.load(kidId)).withdrawListing(event.lessonId);
  }
}
