// ActInPractice.ts – The kid acts in a practice with Ibis: an answer, a message, help, or stop.
import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import type { IbisDeps } from '../IbisDeps.ts';
import { tutorAction } from '../ibisSchemas.ts';

const schema = z.object({ kidId, action: tutorAction });
type Input = z.output<typeof schema>;

// No UnitOfWork: an answer is checked and saved by SubmitAnswer, its own command (one here would wait for its
// locks); help, a message or stop change only the running practice, saved to tutor/current.json (ADR 005).
export const ActInPracticeCommand = defineCommand<true>()('ActInPractice', schema, { unitOfWork: false });

export class ActInPracticeCommandHandler implements RequestHandler<Input, true> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<true> {
    await (await this.deps.ibis.host(input.kidId)).practiceAct(input.action);
    return true;
  }
}
