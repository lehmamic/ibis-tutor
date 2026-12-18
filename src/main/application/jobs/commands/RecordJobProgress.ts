import { z } from 'zod';

import { AGENT_IDS } from '../../../domain/agents/types.ts';
import { MAX_MATERIAL_PAGES } from '../../../domain/material/cleanResult.ts';
import type { JobActivity } from '../../../domain/material/jobProgress.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import type { JobDeps } from '../JobDeps.ts';
import { JOB_ID } from '../jobSchemas.ts';

const MAX_FILES = 40;
const fileName = z.string().min(1).max(200);

const agent = z.enum(AGENT_IDS);

const activity = z.discriminatedUnion('type', [
  z.object({ type: z.literal('agent'), agent, insteadOf: agent.optional() }),
  z.object({
    type: z.literal('files'),
    files: z.array(fileName).max(MAX_FILES),
    pages: z.number().int().min(1).max(MAX_MATERIAL_PAGES),
  }),
  z.object({ type: z.enum(['read', 'readDone', 'readFailed']), file: fileName }),
  z.object({ type: z.literal('skill'), name: z.string().max(200) }),
  z.object({ type: z.literal('drawing') }),
  z.object({ type: z.literal('answer') }),
]);

const schema = z.object({ kidId, jobId: JOB_ID, activity });
type Input = z.output<typeof schema> & { activity: JobActivity };

export const RecordJobProgressCommand = defineCommand<boolean>()('RecordJobProgress', schema, {
  contentLock: () => true,
});

export class RecordJobProgressCommandHandler implements RequestHandler<Input, boolean> {
  private readonly deps: Pick<JobDeps, 'jobs' | 'clock'>;

  constructor(deps: Pick<JobDeps, 'jobs' | 'clock'>) {
    this.deps = deps;
  }

  async handle({ kidId, jobId, activity }: Input): Promise<boolean> {
    const job = await this.deps.jobs.load(kidId, jobId);
    if (!job?.progress(activity, this.deps.clock.now())) return false;
    await this.deps.jobs.save(job);
    return true;
  }
}
