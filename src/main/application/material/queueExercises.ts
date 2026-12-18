import { MaterialJob } from '../../domain/material/MaterialJob.ts';
import type { Job } from '../../domain/material/types.ts';
import type { MaterialDeps } from './MaterialDeps.ts';

type Named = { id: string; name: string };

export function queueExercises(
  deps: Pick<MaterialDeps, 'jobs' | 'clock'>,
  kidId: string,
  subject: Named,
  topic: Named,
  homeworkJobId?: string,
): MaterialJob<Job> {
  const job = MaterialJob.queue<Job>(
    kidId,
    {
      id: deps.jobs.nextId(),
      kind: 'exercises',
      file: '',
      subjectId: subject.id,
      subject: subject.name,
      title: 'Neue Übungen: ' + topic.name,
      topicId: topic.id,
      status: 'running',
      created: deps.clock.now(),
      ...(homeworkJobId ? { homeworkJobId } : {}),
    },
    'inbox',
  );
  deps.jobs.add(job);
  return job;
}
