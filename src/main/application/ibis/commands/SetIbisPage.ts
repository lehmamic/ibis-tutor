// SetIbisPage.ts – The kid moved to another page: Ibis knows where the kid is.
import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import type { IbisDeps } from '../IbisDeps.ts';
import { page } from '../ibisSchemas.ts';

const schema = z.object({ kidId, page });
type Input = z.output<typeof schema>;

// No UnitOfWork: the page the kid is on lives in the panel (memory); nothing of the kid's data is written.
export const SetIbisPageCommand = defineCommand<true>()('SetIbisPage', schema, { unitOfWork: false });

export class SetIbisPageCommandHandler implements RequestHandler<Input, true> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<true> {
    (await this.deps.ibis.host(input.kidId)).setPage(input.page);
    return true;
  }
}
