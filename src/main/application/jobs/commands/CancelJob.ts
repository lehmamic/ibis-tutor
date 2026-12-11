import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import type { JobDeps } from '../JobDeps.ts';
import { JOB_ID } from '../jobSchemas.ts';

const schema = z.object({ kidId, jobId: JOB_ID });
type Input = z.output<typeof schema>;

export const CancelJobCommand = defineCommand<boolean>()('CancelJob', schema, { contentLock: () => true });

export class CancelJobCommandHandler implements RequestHandler<Input, boolean> {
  private readonly deps: Pick<JobDeps, 'jobs' | 'clock' | 'running'>;

  constructor(deps: Pick<JobDeps, 'jobs' | 'clock' | 'running'>) {
    this.deps = deps;
  }

  // Why stop Claude before saving: the runner's own failure waits for this command's lock and then finds the job
  // no longer running, so the cancel wins and no end notice is sent.
  async handle({ kidId, jobId }: Input): Promise<boolean> {
    const job = await this.deps.jobs.load(kidId, jobId);
    if (!job?.cancel(this.deps.clock.now())) return false;
    this.deps.running.cancel(kidId, jobId);
    await this.deps.jobs.save(job);
    return true;
  }
}
