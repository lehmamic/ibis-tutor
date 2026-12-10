// DecideJob.ts – The parents approve or reject a waiting job (Freigaben). Material without a fitting subject needs a
// new subject from them (newSubject). Only after the parents' password (or in the adults mode).
import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, text } from '../../schemas.ts';
import { decideJob } from '../decide.ts';
import type { JobDeps } from '../JobDeps.ts';
import { JOB_ID } from './ApproveJob.ts';

const schema = z.object({
  kidId,
  jobId: JOB_ID,
  approve: z.boolean(),
  newSubject: z.object({ name: text(30), color: text(7) }).optional(),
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

  handle({ kidId, jobId, approve, newSubject }: Input): Promise<boolean> {
    return decideJob(this.deps, kidId, jobId, approve, newSubject);
  }
}
