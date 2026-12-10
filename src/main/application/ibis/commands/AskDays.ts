import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, token } from '../../schemas.ts';
import { clip } from '../clip.ts';
import { daysForm, FORM_SHOWN } from '../forms.ts';
import type { IbisDeps } from '../IbisDeps.ts';

export const askDaysArgs = { text: z.string(), goalId: z.string().optional(), to: z.string().optional() };

const schema = z.object({ kidId, token, args: z.object(askDaysArgs) });
type Input = z.output<typeof schema>;

// Why no UnitOfWork: it only shows a form in the panel; nothing of the kid's data is written.
export const AskDaysCommand = defineCommand<string>()('AskDays', schema, { unitOfWork: false });

export class AskDaysCommandHandler implements RequestHandler<Input, string> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  async handle({ kidId, token, args }: Input): Promise<string> {
    const talk = this.deps.ibis.talk(token, kidId);
    const form = await daysForm(this.deps, kidId, args);
    if (!talk.showForm(clip(args.text, 500) || 'Wann hast du Zeit?', form))
      throw new Error('The kid is practising right now.');
    return FORM_SHOWN;
  }
}
