// GetTalkOverview.ts – Ibis' tool get_overview: everything a talk needs to start.
import { z } from 'zod';

import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, token, toolArgs } from '../../schemas.ts';
import type { IbisDeps } from '../IbisDeps.ts';

const schema = z.object({ kidId, token, args: toolArgs<object>() });
type Input = z.output<typeof schema>;

export const GetTalkOverviewQuery = defineQuery<object>()('GetTalkOverview', schema);

export class GetTalkOverviewQueryHandler implements RequestHandler<Input, object> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  handle(input: Input): Promise<object> {
    return Promise.resolve(this.deps.ibis.talk(input.token, input.kidId).overview());
  }
}
