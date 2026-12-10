import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, token } from '../../schemas.ts';
import { clip } from '../clip.ts';
import type { IbisDeps } from '../IbisDeps.ts';

export const practiceSayArgs = { text: z.string() };

const schema = z.object({ kidId, token, args: z.object(practiceSayArgs) });
type Input = z.output<typeof schema>;

// Why no UnitOfWork: the message only changes the panel next to the task; it is not part of the kid's data.
export const PracticeSayCommand = defineCommand<string>()('PracticeSay', schema, { unitOfWork: false });

export class PracticeSayCommandHandler implements RequestHandler<Input, string> {
  private readonly deps: Pick<IbisDeps, 'ibis'>;

  constructor(deps: Pick<IbisDeps, 'ibis'>) {
    this.deps = deps;
  }

  async handle({ kidId, token, args }: Input): Promise<string> {
    const episode = this.deps.ibis.practice(token, kidId);
    const text = clip(args.text, 500);
    if (!text) throw new Error('Empty message.');
    episode.say(text);
    return 'Shown next to the task (it replaces your last message).';
  }
}
