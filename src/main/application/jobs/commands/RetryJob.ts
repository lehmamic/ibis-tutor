import { z } from 'zod';

import type { MaterialJob } from '../../../domain/material/MaterialJob.ts';
import type { Job } from '../../../domain/material/types.ts';
import { RuleError } from '../../../domain/RuleError.ts';
import { sameTopic } from '../../../domain/topics/scope.ts';
import type { IReferenceRepository } from '../../abstractions/IReferenceRepository.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, text } from '../../schemas.ts';
import type { JobDeps } from '../JobDeps.ts';

const schema = z.object({ kidId, jobId: text(60) });
type Input = z.output<typeof schema>;

type RetryDeps = Pick<JobDeps, 'jobs' | 'topics'> & { references: Pick<IReferenceRepository, 'load'> };

export const RetryJobCommand = defineCommand<true>()('RetryJob', schema, { contentLock: () => true });

export const REFERENCE_JOB_OPEN = new RuleError(
  'Ibis schreibt gerade schon an diesem Spickzettel. Warte, bis er fertig ist.',
  'Another reference job of this topic is open; retry this one after it is done.',
);

export const REFERENCE_WITHDRAWN = new RuleError(
  'Dieser Spickzettel wurde zurückgezogen. Ibis kann ihn neu schreiben, wenn du darum bittest.',
  'The reference sheet of this topic was withdrawn; ask for a new one with request_reference instead of a retry.',
);

// Why one open sheet job per topic: two jobs would write from the same version, and the later one drops the other's lessons.
// Why no retry after a withdrawal: a retried job would be rejected at approval, so only a restart brings the sheet back.
export class RetryJobCommandHandler implements RequestHandler<Input, true> {
  private readonly deps: RetryDeps;

  constructor(deps: RetryDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<true> {
    const job = await this.deps.jobs.load(input.kidId, input.jobId);
    if (!job) return true;
    if (job.kind === 'reference' && job.state.status === 'failed') await this.#onlyReferenceJob(input.kidId, job);
    if (job.retry('inbox')) await this.deps.jobs.save(job);
    return true;
  }

  async #onlyReferenceJob(kidId: string, job: MaterialJob<Job>): Promise<void> {
    const [topics, jobs, book] = await Promise.all([
      this.deps.topics.read(kidId),
      this.deps.jobs.readAll(kidId),
      this.deps.references.load(kidId),
    ]);
    const all = topics.list();
    const onTopic = (id: string | undefined) => sameTopic(all, id, job.state.topicId);
    if (!job.state.reference?.restart && book.ofTopic(onTopic)?.status === 'withdrawn') throw REFERENCE_WITHDRAWN;
    const open = jobs.some(
      (j) =>
        j.id !== job.state.id &&
        j.kind === 'reference' &&
        (j.status === 'running' || j.status === 'waiting') &&
        onTopic(j.topicId),
    );
    if (open) throw REFERENCE_JOB_OPEN;
  }
}
