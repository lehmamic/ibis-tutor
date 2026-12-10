// TalkSay.ts – Ibis' tool say in a talk: a message in the panel, with answers the kid can click.
import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, token, toolArgs } from '../../schemas.ts';
import type { IbisDeps } from '../IbisDeps.ts';

const schema = z.object({ kidId, token, args: toolArgs<{ text: string; options?: string[] }>() });
type Input = z.output<typeof schema>;

// No UnitOfWork: the message goes into the panel and the transcript (Ibis' own notes, not the kid's data).
export const TalkSayCommand = defineCommand<unknown>()('TalkSay', schema, { unitOfWork: false });

export class TalkSayCommandHandler implements RequestHandler<Input, unknown> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  handle(input: Input): Promise<unknown> {
    return Promise.resolve(this.deps.ibis.talk(input.token, input.kidId).say(input.args.text, input.args.options));
  }
}
