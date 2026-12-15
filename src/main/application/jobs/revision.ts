import { KidError } from '../../domain/KidError.ts';
import type { Job, MaterialResult } from '../../domain/material/types.ts';
import { RepresentationError } from '../../domain/representations/RepresentationError.ts';
import { cleanMeta } from '../../domain/representations/RepresentationLibrary.ts';
import { checkValues } from '../../domain/representations/resolve.ts';
import { cleanTemplate } from '../../domain/representations/template.ts';
import type { ParamValues, RepresentationTemplate } from '../../domain/representations/types.ts';
import type { JobDeps } from './JobDeps.ts';

export const NOT_REVISED = 'Claude konnte die Darstellung nicht überarbeiten. Versuch es nochmals.';
export const TASK_GONE = 'Diese Aufgabe gibt es nicht mehr.';
export const VERSION_WAITING = 'Für diese Darstellung wartet schon eine neue Version auf die Freigabe.';

const SUMMARY = 400;

function revisedTemplate(answer: Record<string, unknown>): { template: RepresentationTemplate; values?: ParamValues } {
  try {
    const template = cleanTemplate(answer.template);
    const values = answer.values === undefined ? undefined : checkValues(template.params, answer.values);
    return { template, ...(values ? { values } : {}) };
  } catch (e) {
    if (e instanceof RepresentationError) throw new KidError(NOT_REVISED, { cause: e });
    throw e;
  }
}

// Why a proposal, not a change: the new version waits for the parents like every new template.
export async function revisedResult(
  deps: JobDeps,
  kidId: string,
  job: Readonly<Job>,
  answer: Record<string, unknown>,
): Promise<MaterialResult> {
  const revision = job.revision;
  const task = revision ? (await deps.content.read(kidId)).task(revision.taskId) : undefined;
  if (!revision || !task) throw new KidError(TASK_GONE);
  const { template, values } = revisedTemplate(answer);
  const library = await deps.library.load(kidId);
  library.decide(job.id, false);
  const known = revision.templateId ? library.entry(revision.templateId) : null;
  if (known?.versions.some((v) => v.status === 'pending' && v.origin.jobId !== job.id))
    throw new KidError(VERSION_WAITING);
  const bytes = task.original ? await deps.material.originalBytes(kidId, task.original) : null;
  library.propose(
    {
      ...(known ? { id: known.id } : {}),
      meta: cleanMeta(answer, known?.name ?? template.name),
      template,
      origin: { kidId, jobId: job.id, ...(task.materialId ? { materialId: task.materialId } : {}) },
      ...(bytes && task.original ? { original: { name: task.original, bytes } } : {}),
      created: deps.clock.now(),
    },
    () => deps.ids.newId('rt'),
  );
  return {
    summary: String(answer.summary ?? '').slice(0, SUMMARY),
    kind: 'exercises',
    words: [],
    tasks: [],
    stumblingBlocks: [],
    goals: [],
    templates: library.pendingOf(job.id),
    revised: values ? { values } : {},
  };
}
