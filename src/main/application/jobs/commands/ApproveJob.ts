import { z } from 'zod';

import { newSubjectName } from '../../../domain/material/newSubjectName.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import { autoApproves } from '../autoApproval.ts';
import { decideJob } from '../decide.ts';
import type { JobDeps } from '../JobDeps.ts';
import { JOB_ID } from '../jobSchemas.ts';

const schema = z.object({ kidId, jobId: JOB_ID });
type Input = z.output<typeof schema>;

export const ApproveJobCommand = defineCommand<boolean>()('ApproveJob', schema, { contentLock: () => true });

export class ApproveJobCommandHandler implements RequestHandler<Input, boolean> {
  private readonly deps: JobDeps;

  constructor(deps: JobDeps) {
    this.deps = deps;
  }

  async handle({ kidId, jobId }: Input): Promise<boolean> {
    const job = await this.deps.jobs.load(kidId, jobId);
    if (!job?.isWaiting || !autoApproves(this.deps.mode, kidId, job.kind, this.deps.settings)) return false;
    return decideJob(this.deps, kidId, jobId, true, {
      newSubject: { name: newSubjectName(job.state), color: '' },
      auto: true,
    });
  }
}
