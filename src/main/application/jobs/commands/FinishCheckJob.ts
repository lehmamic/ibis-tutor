import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { filledText, kidId } from '../../schemas.ts';
import type { JobDeps } from '../JobDeps.ts';
import { JOB_ID } from '../jobSchemas.ts';

const schema = z.object({ kidId, jobId: JOB_ID, title: filledText(120) });
type Input = z.output<typeof schema>;

export const FinishCheckJobCommand = defineCommand<boolean>()('FinishCheckJob', schema, { contentLock: () => true });

export class FinishCheckJobCommandHandler implements RequestHandler<Input, boolean> {
  private readonly deps: JobDeps;

  constructor(deps: JobDeps) {
    this.deps = deps;
  }

  async handle({ kidId, jobId, title }: Input): Promise<boolean> {
    const job = await this.deps.jobs.load(kidId, jobId);
    if (!job?.checked(this.deps.clock.now(), title)) return false;
    await this.deps.jobs.save(job);
    return true;
  }
}
