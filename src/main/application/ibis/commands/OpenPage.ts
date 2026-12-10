// OpenPage.ts – Ibis' tool open_page: a page of the app opens for the kid (never during a practice).
import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, token, toolArgs } from '../../schemas.ts';
import type { IbisDeps } from '../IbisDeps.ts';

const schema = z.object({ kidId, token, args: toolArgs<{ page: string; focus?: string }>() });
type Input = z.output<typeof schema>;

// No UnitOfWork: it only switches the page of the window; nothing of the kid's data is written.
export const OpenPageCommand = defineCommand<unknown>()('OpenPage', schema, { unitOfWork: false });

export class OpenPageCommandHandler implements RequestHandler<Input, unknown> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  handle(input: Input): Promise<unknown> {
    return Promise.resolve(this.deps.ibis.talk(input.token, input.kidId).openPage(input.args.page, input.args.focus));
  }
}
