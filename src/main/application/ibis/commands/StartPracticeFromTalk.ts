// StartPracticeFromTalk.ts – Ibis' tool start_practice: a practice with Ibis starts, and the panel belongs to it.
import { z } from 'zod';

import type { PracticeStart } from '../../../../shared/contracts/inputs.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, token, toolArgs } from '../../schemas.ts';
import type { IbisDeps } from '../IbisDeps.ts';

const schema = z.object({ kidId, token, args: toolArgs<PracticeStart>() });
type Input = z.output<typeof schema>;

// No UnitOfWork: the talk hands over to the host (StartIbisPractice): the new practice saves itself to
// tutor/current.json for a crash (ADR 005), a practice it replaces is saved by FinishPractice, its own command.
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
