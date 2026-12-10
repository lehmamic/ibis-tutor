// ListIbisWorksheets.ts – Ibis' tool list_worksheets: the last worksheets.
import { z } from 'zod';

import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, token, toolArgs } from '../../schemas.ts';
import type { IbisDeps } from '../IbisDeps.ts';

const schema = z.object({ kidId, token, args: toolArgs<object>() });
type Input = z.output<typeof schema>;

export const ListIbisWorksheetsQuery = defineQuery<object>()('ListIbisWorksheets', schema);

export class ListIbisWorksheetsQueryHandler implements RequestHandler<Input, object> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  handle(input: Input): Promise<object> {
    return Promise.resolve(this.deps.ibis.talk(input.token, input.kidId).worksheets());
  }
}
