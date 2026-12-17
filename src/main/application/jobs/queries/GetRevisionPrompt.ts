import { z } from 'zod';

import { KidError } from '../../../domain/KidError.ts';
import type { IAgentWording } from '../../abstractions/IAgentWording.ts';
import type { RevisionPrompt } from '../../abstractions/IClaudeWork.ts';
import type { RevisionOrder } from '../../abstractions/IClaudeWork.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { NO_PRIVATE_DETAILS, REVISION_SECTION } from '../../content/orderRules.ts';
import { kidId } from '../../schemas.ts';
import { plainQuestion } from '../../worksheets/plainQuestion.ts';
import type { JobDeps } from '../JobDeps.ts';
import { JOB_ID } from '../jobSchemas.ts';
import { TASK_GONE } from '../revision.ts';

export const revisionOrder: RevisionOrder = {
  instructions: (w: IAgentWording) =>
    `You improve a representation template of the learning app Ibis Tutor (Swiss primary school). Use the skill «${w.skill('representations')}», section "${REVISION_SECTION}". ` +
    'The kid or the parents said the figure of a task looks different from school. Compare the template with the original crop and the photo, if there are any, ' +
    `check your change with draw_representation (at most three rounds) and answer ${w.jsonOnly}: ` +
    '{"template": {…}, "values": {…}, "description": "…", "keywords": ["…"], "summary": "one German sentence for the parents: what changed"}. ' +
    NO_PRIVATE_DETAILS,
  files: ({ original, photo, material }) => [
    ...(original ? [`Original crop of the exercise: ${original}`] : []),
    ...(photo ? [`Photo from the feedback: ${photo}`] : []),
    ...(material.length ? [`Pages the task came from: ${material.join(', ')}`] : []),
  ],
};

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
      order: revisionOrder,
      question: plainQuestion(task),
      name: entry?.name ?? task.representation?.template.name ?? task.topic,
      ...(task.representation ? { template: task.representation.template, values: task.representation.values } : {}),
      ...(task.original ? { original: task.original } : {}),
      ...(revision.photo ? { photo: revision.photo } : {}),
      material,
    };
  }
}
