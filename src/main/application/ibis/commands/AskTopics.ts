// AskTopics.ts – Ibis' tool ask_topics: the form with how well the kid knows each topic of a goal (step 2).
import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, token, toolArgs } from '../../schemas.ts';
import type { IbisDeps } from '../IbisDeps.ts';

const schema = z.object({ kidId, token, args: toolArgs<{ text: string; goalId: string }>() });
type Input = z.output<typeof schema>;

// No UnitOfWork: it only shows a form in the panel (memory); nothing of the kid's data is written.
export const AskTopicsCommand = defineCommand<string>()('AskTopics', schema, { unitOfWork: false });

export class AskTopicsCommandHandler implements RequestHandler<Input, string> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  handle(input: Input): Promise<string> {
    return Promise.resolve(this.deps.ibis.talk(input.token, input.kidId).askTopics(input.args));
  }
}
