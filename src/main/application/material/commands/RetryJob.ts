// RetryJob.ts – A job that failed starts again («Nochmals versuchen»): Claude works on it once the command is saved.
import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, text } from '../../schemas.ts';
import type { MaterialDeps } from '../MaterialDeps.ts';

const schema = z.object({ kidId, jobId: text(60) });
type Input = z.output<typeof schema>;

export const RetryJobCommand = defineCommand<true>()('RetryJob', schema, { contentLock: () => true });

export class RetryJobCommandHandler implements RequestHandler<Input, true> {
  private readonly deps: MaterialDeps;

  constructor(deps: MaterialDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<true> {
    const job = await this.deps.jobs.load(input.kidId, input.jobId);
    if (job?.retry('inbox')) await this.deps.jobs.save(job);
    return true;
  }
}
