import type { ReferenceWithdrawn } from '../../../domain/lessons/events.ts';
import type { MaterialJob } from '../../../domain/material/MaterialJob.ts';
import type { Job } from '../../../domain/material/types.ts';
import { sameTopic } from '../../../domain/topics/scope.ts';
import type { IDomainEventHandler } from '../../abstractions/IDomainEventHandler.ts';
import type { LessonDeps } from '../LessonDeps.ts';

type Deps = Pick<LessonDeps, 'references' | 'jobs' | 'topics' | 'clock'>;

// Why: an open job would bring the withdrawn sheet back, and its versions need no more notice in the parents' inbox.
export class StopReferenceJobsOnWithdrawal implements IDomainEventHandler<ReferenceWithdrawn> {
  readonly type = 'ReferenceWithdrawn';
  private readonly deps: Deps;

  constructor(deps: Deps) {
    this.deps = deps;
  }

  async handle(kidId: string, event: ReferenceWithdrawn): Promise<void> {
    const [topics, book, jobs] = await Promise.all([
      this.deps.topics.read(kidId),
      this.deps.references.current(kidId),
      this.deps.jobs.readAll(kidId),
    ]);
    const all = topics.list();
    const versionJobs = new Set(
      book
        .list()
        .find((s) => s.id === event.referenceId)
        ?.versions.map((v) => v.jobId),
    );
    const open = (j: Job) =>
      j.kind === 'reference' &&
      (j.status === 'running' || j.status === 'waiting') &&
      sameTopic(all, j.topicId, event.topicId);
    for (const found of jobs.filter((j) => versionJobs.has(j.id) || open(j))) {
      const job = await this.deps.jobs.load(kidId, found.id);
      if (job && this.#close(job)) await this.deps.jobs.save(job);
    }
  }

  #close(job: MaterialJob<Job>): boolean {
    if (job.state.status === 'running') return job.cancel(this.deps.clock.now());
    if (job.state.status !== 'waiting') return job.notice();
    job.reject();
    return true;
  }
}
