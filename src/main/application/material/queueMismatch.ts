import { MaterialJob } from '../../domain/material/MaterialJob.ts';
import type { Job } from '../../domain/material/types.ts';
import { baseItemId } from '../../domain/methods/stumblingBlocks.ts';
import type { MaterialDeps } from './MaterialDeps.ts';

const TITLE = 'Darstellung überarbeiten: ';
const NAME = 60;

type Deps = Pick<MaterialDeps, 'jobs' | 'subjects' | 'clock'> & {
  content: Pick<MaterialDeps['content'], 'read'>;
  materials: Pick<MaterialDeps['materials'], 'list'>;
};

export type MismatchOutcome = 'queued' | 'taskGone' | 'noFigure' | 'alreadyOpen';

// Why a job: Claude revises the template in the background; the new version waits for the parents.
export async function queueMismatch(
  deps: Deps,
  kidId: string,
  { taskId: shownId, by, photo }: { taskId: string; by: 'kid' | 'parents'; photo?: string },
): Promise<MismatchOutcome> {
  const taskId = baseItemId(shownId);
  const task = (await deps.content.read(kidId)).task(taskId);
  if (!task) return 'taskGone';
  if (!task.representation && !task.original && !task.graphic) return 'noFigure';
  const open = (await deps.jobs.loadAll(kidId)).some(
    (j) => j.kind === 'representation' && j.state.revision?.taskId === taskId && (j.isRunning || j.isWaiting),
  );
  if (open) return 'alreadyOpen';
  const pages = task.materialId
    ? ((await deps.materials.list(kidId)).find((m) => m.id === task.materialId)?.files ?? [])
    : [];
  const files = [...pages, ...(photo ? [photo] : [])];
  const source = task.representation?.source;
  const subject = (await deps.subjects.read(kidId)).byId(task.subject);
  const name = (task.representation?.template.name ?? task.topic).slice(0, NAME);
  const job = MaterialJob.queue<Job>(
    kidId,
    {
      id: deps.jobs.nextId(),
      kind: 'representation',
      file: '',
      subjectId: task.subject,
      subject: subject?.name ?? '',
      title: TITLE + name,
      ...(task.topicId ? { topicId: task.topicId } : {}),
      revision: {
        taskId,
        ...(source ? { templateId: source.id, version: source.version } : {}),
        ...(photo ? { photo } : {}),
        ...(files.length ? { files } : {}),
      },
      status: 'running',
      created: deps.clock.now(),
    },
    'inbox',
  );
  job.mismatchReported(taskId, by, !!photo);
  deps.jobs.add(job);
  return 'queued';
}
