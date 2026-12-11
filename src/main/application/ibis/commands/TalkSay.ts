import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { boundedList, kidId, requiredText, token } from '../../schemas.ts';
import type { IbisDeps } from '../IbisDeps.ts';

const MAX_OPTIONS = 4;
const OPTION_LENGTH = 40;

export const talkSayArgs = { text: requiredText(500), options: boundedList(MAX_OPTIONS, OPTION_LENGTH) };

const schema = z.object({ kidId, token, args: z.object(talkSayArgs) });
type Input = z.output<typeof schema>;

// Why no UnitOfWork: the message goes into the panel and the transcript (Ibis' own notes, not the kid's data).
export const TalkSayCommand = defineCommand<string>()('TalkSay', schema, { unitOfWork: false });

export class TalkSayCommandHandler implements RequestHandler<Input, string> {
  private readonly deps: Pick<IbisDeps, 'ibis'>;

  constructor(deps: Pick<IbisDeps, 'ibis'>) {
    this.deps = deps;
  }

  async handle({ kidId, token, args }: Input): Promise<string> {
    const talk = this.deps.ibis.talk(token, kidId);
    const { text, options } = args;
    if (!talk.say(text, options.length ? options : undefined))
      throw new Error('The kid is practising right now. Wait until the practice is finished.');
    return 'Shown.';
  }
}
