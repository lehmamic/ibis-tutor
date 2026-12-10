// PracticeSay.ts – Ibis' tool say in a practice: a message in the speech bubble next to the task.
import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, token, toolArgs } from '../../schemas.ts';
import type { IbisDeps } from '../IbisDeps.ts';

const schema = z.object({ kidId, token, args: toolArgs<{ text: string }>() });
type Input = z.output<typeof schema>;

// No UnitOfWork: the message is part of the running practice, which saves itself to tutor/current.json for a
// crash (ADR 005); nothing else of the kid's data is written.
export const PracticeSayCommand = defineCommand<unknown>()('PracticeSay', schema, { unitOfWork: false });

export class PracticeSayCommandHandler implements RequestHandler<Input, unknown> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  handle(input: Input): Promise<unknown> {
    return Promise.resolve(this.deps.ibis.practice(input.token, input.kidId).say(input.args.text));
  }
}
