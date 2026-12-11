import { z } from 'zod';

import type { Job } from '../../../domain/material/types.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import type { JobDeps } from '../JobDeps.ts';
import { JOB_ID } from '../jobSchemas.ts';

const schema = z.object({ kidId, jobId: JOB_ID });
type Input = z.output<typeof schema>;

export const StartJobRunCommand = defineCommand<Job | null>()('StartJobRun', schema, { contentLock: () => true });

export class StartJobRunCommandHandler implements RequestHandler<Input, Job | null> {
  private readonly deps: JobDeps;

  constructor(deps: JobDeps) {
    this.deps = deps;
  }

  async handle({ kidId, jobId }: Input): Promise<Job | null> {
    const job = await this.deps.jobs.load(kidId, jobId);
    if (!job?.isRunning) return null;
    job.startRun(this.deps.clock.now());
    // Why saved before Claude starts: after a crash the job is still "running" on disk and resumeJobs() starts it again.
    await this.deps.jobs.save(job);
    return { ...structuredClone(job.state), kind: job.kind };
  }
}
