import { z } from 'zod';

import { KidError } from '../../../domain/KidError.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, strictOneOf, text } from '../../schemas.ts';
import type { MaterialDeps } from '../MaterialDeps.ts';
import { optionalPhoto } from '../materialSchemas.ts';
import { type MismatchOutcome, queueMismatch } from '../queueMismatch.ts';

export const NO_FIGURE = 'Diese Aufgabe hat keine Abbildung.';
export const ALREADY_REPORTED = 'Die Rückmeldung zu dieser Aufgabe wird schon bearbeitet.';
const TASK_GONE = 'Diese Aufgabe gibt es nicht mehr.';

const REFUSED: Record<Exclude<MismatchOutcome, 'queued'>, string> = {
  taskGone: TASK_GONE,
  noFigure: NO_FIGURE,
  alreadyOpen: ALREADY_REPORTED,
};

const schema = z.object({
  kidId,
  taskId: text(40),
  by: strictOneOf(['kid', 'parents']),
  photo: optionalPhoto,
});
type Input = z.output<typeof schema>;

export const ReportRepresentationMismatchCommand = defineCommand<true>()('ReportRepresentationMismatch', schema, {
  access: (input) => (input.by === 'parents' ? 'parents' : undefined),
  contentLock: () => true,
});

export class ReportRepresentationMismatchCommandHandler implements RequestHandler<Input, true> {
  private readonly deps: MaterialDeps;

  constructor(deps: MaterialDeps) {
    this.deps = deps;
  }

  // Why the photo first: a refused report saves nothing, the unit of work drops the photo with it.
  async handle({ kidId, taskId, by, photo }: Input): Promise<true> {
    const [saved] = photo ? this.deps.material.addUpload(kidId, photo.slice(0, 1)) : [];
    const outcome = await queueMismatch(this.deps, kidId, { taskId, by, photo: saved });
    if (outcome !== 'queued') throw new KidError(REFUSED[outcome]);
    return true;
  }
}
