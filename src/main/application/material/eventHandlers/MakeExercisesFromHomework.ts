import type { HomeworkApproved } from '../../../domain/material/events.ts';
import type { IDomainEventHandler } from '../../abstractions/IDomainEventHandler.ts';
import type { MaterialDeps } from '../MaterialDeps.ts';
import { queueExercises } from '../queueExercises.ts';

type Deps = Pick<MaterialDeps, 'jobs' | 'clock' | 'subjects' | 'topics'>;

export class MakeExercisesFromHomework implements IDomainEventHandler<HomeworkApproved> {
  readonly type = 'HomeworkApproved';
  private readonly deps: Deps;

  constructor(deps: Deps) {
    this.deps = deps;
  }

  // Why current: the approval may have just made the subject and the topic, before they are saved.
  async handle(kidId: string, event: HomeworkApproved): Promise<void> {
    const subject = (await this.deps.subjects.current(kidId)).byId(event.subject);
    const topic = (await this.deps.topics.current(kidId)).canonical(event.topicId);
    if (subject && topic) queueExercises(this.deps, kidId, subject, topic, event.jobId);
  }
}
