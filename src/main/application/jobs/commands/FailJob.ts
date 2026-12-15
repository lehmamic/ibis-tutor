import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, text } from '../../schemas.ts';
import type { JobDeps } from '../JobDeps.ts';
import { JOB_ID } from '../jobSchemas.ts';

const schema = z.object({ kidId, jobId: JOB_ID, error: text(300) });
type Input = z.output<typeof schema>;

export const FailJobCommand = defineCommand<boolean>()('FailJob', schema, { contentLock: () => true });

export class FailJobCommandHandler implements RequestHandler<Input, boolean> {
  private readonly deps: JobDeps;

  constructor(deps: JobDeps) {
    this.deps = deps;
  }

  async handle({ kidId, jobId, error }: Input): Promise<boolean> {
    const job = await this.deps.jobs.load(kidId, jobId);
    if (!job?.isRunning) return false;
    job.followTopic((await this.deps.topics.read(kidId)).canonical(job.state.topicId));
    job.fail(error, this.deps.clock.now());
    (await this.deps.library.load(kidId)).decide(job.state.id, false);
    await this.deps.jobs.save(job);
    return true;
  }
}
