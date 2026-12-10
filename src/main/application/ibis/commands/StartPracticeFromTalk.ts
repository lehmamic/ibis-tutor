import { z } from 'zod';

import type { PracticeStart } from '../../../../shared/contracts/inputs.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, token, toolArgs } from '../../schemas.ts';
import type { IbisDeps } from '../IbisDeps.ts';

const schema = z.object({ kidId, token, args: toolArgs<PracticeStart>() });
type Input = z.output<typeof schema>;

// Why no UnitOfWork: the talk hands over to the host, which sends StartPracticeWithIbis with its own locks and
// unit of work; one here would make that nested command wait for its locks forever.
export const StartPracticeFromTalkCommand = defineCommand<unknown>()('StartPracticeFromTalk', schema, {
  unitOfWork: false,
});

export class StartPracticeFromTalkCommandHandler implements RequestHandler<Input, unknown> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  handle(input: Input): Promise<unknown> {
    return Promise.resolve(this.deps.ibis.talk(input.token, input.kidId).startPractice(input.args));
  }
}
