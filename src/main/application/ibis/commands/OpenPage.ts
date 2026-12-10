import { z } from 'zod';

import { IBIS_PAGES, type IbisPage } from '../../../../shared/contracts/inputs.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, token } from '../../schemas.ts';
import { clip } from '../clip.ts';
import type { IbisDeps } from '../IbisDeps.ts';

export const openPageArgs = { page: z.string(), focus: z.string().optional() };

const schema = z.object({ kidId, token, args: z.object(openPageArgs) });
type Input = z.output<typeof schema>;

const isPage = (page: string): page is IbisPage => (IBIS_PAGES as readonly string[]).includes(page);

// Why no UnitOfWork: it only switches the page of the window; nothing of the kid's data is written.
export const OpenPageCommand = defineCommand<string>()('OpenPage', schema, { unitOfWork: false });

export class OpenPageCommandHandler implements RequestHandler<Input, string> {
  private readonly deps: Pick<IbisDeps, 'ibis'>;

  constructor(deps: Pick<IbisDeps, 'ibis'>) {
    this.deps = deps;
  }

  async handle({ kidId, token, args }: Input): Promise<string> {
    const talk = this.deps.ibis.talk(token, kidId);
    const { page } = args;
    if (!isPage(page)) throw new Error('Unknown page. One of: ' + IBIS_PAGES.join(', '));
    if (!talk.openPage(page, args.focus ? clip(args.focus, 60) : undefined))
      throw new Error('The kid is practising right now. Do not open pages until the practice is finished.');
    return 'Opened ' + page + '.';
  }
}
