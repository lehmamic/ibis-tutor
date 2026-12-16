import { z } from 'zod';

import { MaterialJob } from '../../../domain/material/MaterialJob.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { autoApproves } from '../autoApproval.ts';
import type { JobDeps } from '../JobDeps.ts';

export type OpenJobs = { kidId: string; resume: string[]; approve: string[] }[];

const schema = z.object({});
type Input = z.output<typeof schema>;

export const ListOpenJobsQuery = defineQuery<OpenJobs>()('ListOpenJobs', schema);

type Deps = Pick<JobDeps, 'kids' | 'jobs' | 'mode' | 'settings'>;

export class ListOpenJobsQueryHandler implements RequestHandler<Input, OpenJobs> {
  private readonly deps: Deps;

  constructor(deps: Deps) {
    this.deps = deps;
  }

  async handle(_input: Input): Promise<OpenJobs> {
    const { kids, jobs, mode, settings } = this.deps;
    const open: OpenJobs = [];
    for (const kid of await kids.list()) {
      const inbox = await jobs.readAll(kid.id);
      const resume = inbox.filter((job) => job.status === 'running').map((job) => job.id);
      const approve = inbox
        .filter(
          (job) =>
            job.status === 'waiting' && autoApproves(mode, kid.id, MaterialJob.restore(kid.id, job).kind, settings),
        )
        .map((job) => job.id);
      if (resume.length || approve.length) open.push({ kidId: kid.id, resume, approve });
    }
    return open;
  }
}
