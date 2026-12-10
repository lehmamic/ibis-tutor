import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, token, toolArgs } from '../../schemas.ts';
import type { IbisDeps } from '../IbisDeps.ts';

const schema = z.object({ kidId, token, args: toolArgs<{ summary: string; level?: number }>() });
type Input = z.output<typeof schema>;

// Why no UnitOfWork: the practice is saved by FinishPractice, sent as its own command with its own unit of work.
export const FinishSessionCommand = defineCommand<string>()('FinishSession', schema, { unitOfWork: false });

export class FinishSessionCommandHandler implements RequestHandler<Input, string> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  handle(input: Input): Promise<string> {
    return Promise.resolve(this.deps.ibis.practice(input.token, input.kidId).finish(input.args));
  }
}
