import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import type { IbisDeps } from '../IbisDeps.ts';
import { formAnswer } from '../ibisSchemas.ts';

const schema = z.object({ kidId, answer: formAnswer });
type Input = z.output<typeof schema>;

// Why no UnitOfWork: the host saves the answer with its own command (SetDayTimes or SetTopicLevels), which takes the
// locks; a unit of work here would wait for the same locks.
export const AnswerIbisFormCommand = defineCommand<true>()('AnswerIbisForm', schema, { unitOfWork: false });

export class AnswerIbisFormCommandHandler implements RequestHandler<Input, true> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<true> {
    await (await this.deps.ibis.host(input.kidId)).formAnswer(input.answer);
    return true;
  }
}
