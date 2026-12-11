import { z } from 'zod';

import { timingReport } from '../../../domain/material/jobTimings.ts';
import type { JobTimingReport } from '../../../domain/material/types.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import type { JobDeps } from '../JobDeps.ts';

const schema = z.object({});
type Input = z.output<typeof schema>;

export const GetJobTimingsQuery = defineQuery<JobTimingReport>()('GetJobTimings', schema, { access: 'parents' });

type Deps = Pick<JobDeps, 'kids' | 'jobs'>;

export class GetJobTimingsQueryHandler implements RequestHandler<Input, JobTimingReport> {
  private readonly deps: Deps;

  constructor(deps: Deps) {
    this.deps = deps;
  }

  async handle(_input: Input): Promise<JobTimingReport> {
    const finished = [];
    for (const kid of await this.deps.kids.list())
      finished.push(...(await this.deps.jobs.readAll(kid.id)).filter((job) => job.status !== 'running'));
    const timings = finished.flatMap((job) => (job.timing ? [job.timing] : []));
    return timingReport(timings, finished.length - timings.length);
  }
}
