import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, text } from '../../schemas.ts';
import type { MaterialDeps } from '../MaterialDeps.ts';
import { queueExercises } from '../queueExercises.ts';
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
    const job = queueExercises(this.deps, input.kidId, subject, topic);
    job.requested();
    return true;
  }
}
