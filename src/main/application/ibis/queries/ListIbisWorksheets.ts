import { z } from 'zod';

import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, token } from '../../schemas.ts';
import type { IbisDeps } from '../IbisDeps.ts';
import { worksheetList } from '../overview.ts';

export const listWorksheetsArgs = {};

const schema = z.object({ kidId, token, args: z.object(listWorksheetsArgs) });
type Input = z.output<typeof schema>;

export const ListIbisWorksheetsQuery = defineQuery<object>()('ListIbisWorksheets', schema);

export class ListIbisWorksheetsQueryHandler implements RequestHandler<Input, object> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  handle({ kidId, token }: Input): Promise<object> {
    this.deps.ibis.talk(token, kidId);
    return worksheetList(this.deps, kidId);
  }
}
