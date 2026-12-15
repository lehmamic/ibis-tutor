import { z } from 'zod';

import { baseTaskId } from '../../../domain/content/variant.ts';
import { KidError } from '../../../domain/KidError.ts';
import { MaterialJob } from '../../../domain/material/MaterialJob.ts';
import type { Job } from '../../../domain/material/types.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, strictOneOf, text } from '../../schemas.ts';
import type { MaterialDeps } from '../MaterialDeps.ts';
import { materialUploads } from '../materialSchemas.ts';

export const NO_FIGURE = 'Diese Aufgabe hat keine Abbildung.';
export const ALREADY_REPORTED = 'Die Rückmeldung zu dieser Aufgabe wird schon bearbeitet.';
const TASK_GONE = 'Diese Aufgabe gibt es nicht mehr.';
const TITLE = 'Darstellung überarbeiten: ';
const NAME = 60;

const schema = z.object({
  kidId,
  taskId: text(40),
  by: strictOneOf(['kid', 'parents']),
  photo: z
    .unknown()
    .optional()
    .transform((v) => (v === undefined || (Array.isArray(v) && !v.length) ? undefined : v))
    .pipe(materialUploads.optional()),
});
type Input = z.output<typeof schema>;

export const ReportRepresentationMismatchCommand = defineCommand<true>()('ReportRepresentationMismatch', schema, {
  access: (input) => (input.by === 'parents' ? 'parents' : undefined),
  contentLock: () => true,
});

// Why a job: Claude revises the template in the background; the new version waits for the parents.
export class ReportRepresentationMismatchCommandHandler implements RequestHandler<Input, true> {
  private readonly deps: MaterialDeps;

  constructor(deps: MaterialDeps) {
    this.deps = deps;
  }

  async handle({ kidId, taskId: shownId, by, photo }: Input): Promise<true> {
    const taskId = baseTaskId(shownId);
    const task = (await this.deps.content.read(kidId)).task(taskId);
    if (!task) throw new KidError(TASK_GONE);
    if (!task.representation && !task.original && !task.graphic) throw new KidError(NO_FIGURE);
    const open = (await this.deps.jobs.loadAll(kidId)).some(
      (j) => j.kind === 'representation' && j.state.revision?.taskId === taskId && (j.isRunning || j.isWaiting),
    );
    if (open) throw new KidError(ALREADY_REPORTED);
    const [saved] = photo ? this.deps.material.addUpload(kidId, photo.slice(0, 1)) : [];
    const pages = task.materialId
      ? ((await this.deps.materials.list(kidId)).find((m) => m.id === task.materialId)?.files ?? [])
      : [];
    const files = [...pages, ...(saved ? [saved] : [])];
    const source = task.representation?.source;
    const subject = (await this.deps.subjects.read(kidId)).byId(task.subject);
    const name = (task.representation?.template.name ?? task.topic).slice(0, NAME);
    const job = MaterialJob.queue<Job>(
      kidId,
      {
        id: this.deps.jobs.nextId(),
        kind: 'representation',
        file: '',
        subjectId: task.subject,
        subject: subject?.name ?? '',
        title: TITLE + name,
        ...(task.topicId ? { topicId: task.topicId } : {}),
        revision: {
          taskId,
          ...(source ? { templateId: source.id, version: source.version } : {}),
          ...(saved ? { photo: saved } : {}),
          ...(files.length ? { files } : {}),
        },
        status: 'running',
        created: this.deps.clock.now(),
      },
      'inbox',
    );
    job.mismatchReported(taskId, by, !!saved);
    this.deps.jobs.add(job);
    return true;
  }
}
