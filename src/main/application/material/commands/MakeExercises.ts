// MakeExercises.ts – The kid asks for new exercises on a topic. Returns once the job is saved (a topic that is gone is an
// error the page shows; a merge of the topic comes before or after, never in between); Claude works after the save.
// Ibis hears about it.
import { z } from 'zod';

import { MaterialJob } from '../../../domain/material/MaterialJob.ts';
import type { Job } from '../../../domain/material/types.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, text } from '../../schemas.ts';
import type { MaterialDeps } from '../MaterialDeps.ts';
import { exercisesPlace } from '../queueMaterial.ts';

const schema = z.object({ kidId, subjectId: text(20), topicId: text(60) });
type Input = z.output<typeof schema>;

export const MakeExercisesCommand = defineCommand<true>()('MakeExercises', schema, { contentLock: () => true });

export class MakeExercisesCommandHandler implements RequestHandler<Input, true> {
  private readonly deps: MaterialDeps;

  constructor(deps: MaterialDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<true> {
    const { subject, topic } = exercisesPlace(
      await this.deps.subjects.load(input.kidId),
      await this.deps.topics.load(input.kidId),
      input.subjectId,
      input.topicId,
    );
    const job = MaterialJob.queue<Job>(
      input.kidId,
      {
        id: this.deps.jobs.nextId(),
        kind: 'exercises',
        file: '',
        subjectId: subject.id,
        subject: subject.name,
        title: 'Neue Übungen: ' + topic.name,
        topicId: topic.id,
        status: 'running',
        created: this.deps.clock.now(),
      },
      'inbox',
    );
    job.requested();
    this.deps.jobs.add(job);
    return true;
  }
}
