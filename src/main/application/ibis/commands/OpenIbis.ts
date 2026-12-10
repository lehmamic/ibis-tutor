// OpenIbis.ts – The kid opens a page: Ibis greets once per app start, then the panel shows what is going on.
import { z } from 'zod';

import type { IbisView } from '../../../../shared/views/ibis.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import type { IbisDeps } from '../IbisDeps.ts';
import { page } from '../ibisSchemas.ts';

const schema = z.object({ kidId, page });
type Input = z.output<typeof schema>;

// No UnitOfWork: the greeting and the page live in the panel (memory); nothing of the kid's data is written.
export const OpenIbisCommand = defineCommand<IbisView>()('OpenIbis', schema, { unitOfWork: false });

export class OpenIbisCommandHandler implements RequestHandler<Input, IbisView> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<IbisView> {
    const host = await this.deps.ibis.host(input.kidId);
    host.open(input.page);
    return host.view();
  }
}
