import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, token } from '../../schemas.ts';
import { clip } from '../clip.ts';
import { FORM_SHOWN, topicsForm } from '../forms.ts';
import type { IbisDeps } from '../IbisDeps.ts';

export const askTopicsArgs = { text: z.string(), goalId: z.string() };

const schema = z.object({ kidId, token, args: z.object(askTopicsArgs) });
type Input = z.output<typeof schema>;

// Why no UnitOfWork: it only shows a form in the panel; nothing of the kid's data is written.
export const AskTopicsCommand = defineCommand<string>()('AskTopics', schema, { unitOfWork: false });

export class AskTopicsCommandHandler implements RequestHandler<Input, string> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  async handle({ kidId, token, args }: Input): Promise<string> {
    const talk = this.deps.ibis.talk(token, kidId);
    const form = await topicsForm(this.deps, kidId, args.goalId);
    if (!talk.showForm(clip(args.text, 500) || 'Was kannst du schon?', form))
      throw new Error('The kid is practising right now.');
    return FORM_SHOWN;
  }
}
