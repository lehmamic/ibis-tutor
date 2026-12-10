import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, token } from '../../schemas.ts';
import { clip } from '../clip.ts';
import type { IbisDeps } from '../IbisDeps.ts';

export const talkSayArgs = { text: z.string(), options: z.array(z.string()).optional() };

const schema = z.object({ kidId, token, args: z.object(talkSayArgs) });
type Input = z.output<typeof schema>;

const MAX_OPTIONS = 4;

// Why no UnitOfWork: the message goes into the panel and the transcript (Ibis' own notes, not the kid's data).
export const TalkSayCommand = defineCommand<string>()('TalkSay', schema, { unitOfWork: false });

export class TalkSayCommandHandler implements RequestHandler<Input, string> {
  private readonly deps: Pick<IbisDeps, 'ibis'>;

  constructor(deps: Pick<IbisDeps, 'ibis'>) {
    this.deps = deps;
  }

  async handle({ kidId, token, args }: Input): Promise<string> {
    const talk = this.deps.ibis.talk(token, kidId);
    const text = clip(args.text, 500);
    if (!text) throw new Error('Empty message.');
    const options = (args.options ?? []).map((o) => clip(o, 40)).filter(Boolean);
    if (options.length > MAX_OPTIONS) throw new Error(`At most ${MAX_OPTIONS} options.`);
    if (!talk.say(text, options.length ? options : undefined))
      throw new Error('The kid is practising right now. Wait until the practice is finished.');
    return 'Shown.';
  }
}
