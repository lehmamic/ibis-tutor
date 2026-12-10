import { z } from 'zod';

import type { MaterialResult } from '../../../domain/material/types.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { filledText, kidId, list } from '../../schemas.ts';
import { autoApproves } from '../autoApproval.ts';
import type { JobDeps } from '../JobDeps.ts';
import { recognise } from '../recognise.ts';
import { JOB_ID } from './ApproveJob.ts';

const schema = z.object({
  kidId,
  jobId: JOB_ID,
  title: filledText(120),
  // Why not checked field by field: only the job runner sends this command, with a result it cleaned (clean()).
  result: z.custom<MaterialResult>((v) => typeof v === 'object' && v !== null),
  reading: z
    .object({
      subject: filledText(60),
      suggestedSubject: filledText(30),
      topics: list(20, 60),
      goalId: filledText(60),
      topic: filledText(60),
      suggestedTopic: filledText(60),
    })
    .optional(),
});
type Input = z.output<typeof schema>;

export const RecordJobResultCommand = defineCommand<boolean>()('RecordJobResult', schema, { contentLock: () => true });

export class RecordJobResultCommandHandler implements RequestHandler<Input, boolean> {
  private readonly deps: JobDeps;

  constructor(deps: JobDeps) {
    this.deps = deps;
  }

  async handle({ kidId, jobId, title, result, reading }: Input): Promise<boolean> {
    const { jobs, mode } = this.deps;
    const job = await jobs.load(kidId, jobId);
    if (!job?.isRunning) return false;
    const topics = await this.deps.topics.read(kidId);
    const material = job.kind === 'material';
    const place =
      material && reading
        ? recognise(job.state, reading, {
            subjects: await this.deps.subjects.read(kidId),
            goals: await this.deps.goals.read(kidId),
            topics,
          })
        : undefined;
    const auto = autoApproves(mode, kidId, job.kind);
    job.read({ title: material ? title : undefined, result, place }, auto ? null : { adults: mode.isAdults() });
    job.followTopic(topics.canonical(job.state.topicId));
    await jobs.save(job);
    return true;
  }
}
