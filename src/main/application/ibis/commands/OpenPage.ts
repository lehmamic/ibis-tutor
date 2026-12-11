import { z } from 'zod';

import { IBIS_PAGES } from '../../../../shared/contracts/inputs.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { filledText, kidId, strictOneOf, token } from '../../schemas.ts';
import type { IbisDeps } from '../IbisDeps.ts';

export const openPageArgs = { page: strictOneOf(IBIS_PAGES), focus: filledText(60) };

const schema = z.object({ kidId, token, args: z.object(openPageArgs) });
type Input = z.output<typeof schema>;

// Why no UnitOfWork: it only switches the page of the window; nothing of the kid's data is written.
export const OpenPageCommand = defineCommand<string>()('OpenPage', schema, { unitOfWork: false });

export class OpenPageCommandHandler implements RequestHandler<Input, string> {
  private readonly deps: Pick<IbisDeps, 'ibis'>;

  constructor(deps: Pick<IbisDeps, 'ibis'>) {
    this.deps = deps;
  }

  async handle({ kidId, token, args }: Input): Promise<string> {
    const talk = this.deps.ibis.talk(token, kidId);
    const { page, focus } = args;
    if (!talk.openPage(page, focus))
      throw new Error('The kid is practising right now. Do not open pages until the practice is finished.');
    return 'Opened ' + page + '.';
  }
}
