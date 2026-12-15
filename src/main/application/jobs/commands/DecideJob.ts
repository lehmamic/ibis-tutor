import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, text } from '../../schemas.ts';
import { decideJob } from '../decide.ts';
import type { JobDeps } from '../JobDeps.ts';
import { JOB_ID } from '../jobSchemas.ts';

const schema = z.object({
  kidId,
  jobId: JOB_ID,
  approve: z.boolean(),
  newSubject: z.object({ name: text(30), color: text(7) }).optional(),
  kidMayOpen: z.boolean().optional(),
});
type Input = z.output<typeof schema>;

export const DecideJobCommand = defineCommand<boolean>()('DecideJob', schema, {
  access: 'parents',
  contentLock: () => true,
});

export class DecideJobCommandHandler implements RequestHandler<Input, boolean> {
  private readonly deps: JobDeps;

  constructor(deps: JobDeps) {
    this.deps = deps;
  }

  handle({ kidId, jobId, approve, newSubject, kidMayOpen }: Input): Promise<boolean> {
    return decideJob(this.deps, kidId, jobId, approve, { newSubject, kidMayOpen });
  }
}
