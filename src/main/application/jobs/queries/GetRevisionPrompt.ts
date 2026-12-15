import { z } from 'zod';

import { KidError } from '../../../domain/KidError.ts';
import type { RevisionPrompt } from '../../abstractions/IClaudeWork.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import { plainQuestion } from '../../worksheets/plainQuestion.ts';
import type { JobDeps } from '../JobDeps.ts';
import { JOB_ID } from '../jobSchemas.ts';
import { TASK_GONE } from '../revision.ts';

const schema = z.object({ kidId, jobId: JOB_ID });
type Input = z.output<typeof schema>;

export const GetRevisionPromptQuery = defineQuery<RevisionPrompt>()('GetRevisionPrompt', schema);

type Deps = Pick<JobDeps, 'jobs' | 'content' | 'library' | 'materials'>;

export class GetRevisionPromptQueryHandler implements RequestHandler<Input, RevisionPrompt> {
  private readonly deps: Deps;

  constructor(deps: Deps) {
    this.deps = deps;
  }

  async handle({ kidId, jobId }: Input): Promise<RevisionPrompt> {
    const job = await this.deps.jobs.read(kidId, jobId);
    const revision = job?.revision;
    const task = revision ? (await this.deps.content.read(kidId)).task(revision.taskId) : undefined;
    if (!revision || !task) throw new KidError(TASK_GONE);
    const entry = revision.templateId ? (await this.deps.library.read()).entry(revision.templateId) : null;
    const material = task.materialId
      ? ((await this.deps.materials.list(kidId)).find((m) => m.id === task.materialId)?.files ?? [])
      : [];
    return {
      question: plainQuestion(task),
      name: entry?.name ?? task.representation?.template.name ?? task.topic,
      ...(task.representation ? { template: task.representation.template, values: task.representation.values } : {}),
      ...(task.original ? { original: task.original } : {}),
      ...(revision.photo ? { photo: revision.photo } : {}),
      material,
    };
  }
}
