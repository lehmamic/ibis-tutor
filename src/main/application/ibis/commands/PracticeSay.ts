import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, requiredText, token } from '../../schemas.ts';
import type { IbisDeps } from '../IbisDeps.ts';

export const practiceSayArgs = { text: requiredText(500) };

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
    const { text } = args;
    episode.say(text);
    return 'Shown to the kid.';
  }
}
