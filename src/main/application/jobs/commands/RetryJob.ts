import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, text } from '../../schemas.ts';
import type { JobDeps } from '../JobDeps.ts';

const schema = z.object({ kidId, jobId: text(60) });
type Input = z.output<typeof schema>;

export const RetryJobCommand = defineCommand<true>()('RetryJob', schema, { contentLock: () => true });

export class RetryJobCommandHandler implements RequestHandler<Input, true> {
  private readonly deps: Pick<JobDeps, 'jobs'>;

  constructor(deps: Pick<JobDeps, 'jobs'>) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<true> {
    const job = await this.deps.jobs.load(input.kidId, input.jobId);
    if (job?.retry('inbox')) await this.deps.jobs.save(job);
    return true;
  }
}
