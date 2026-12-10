import { z } from 'zod';

import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, token } from '../../schemas.ts';
import type { IbisDeps } from '../IbisDeps.ts';
import { talkOverview } from '../overview.ts';

export const getOverviewArgs = {};

const schema = z.object({ kidId, token, args: z.object(getOverviewArgs) });
type Input = z.output<typeof schema>;

export const GetTalkOverviewQuery = defineQuery<object>()('GetTalkOverview', schema);

export class GetTalkOverviewQueryHandler implements RequestHandler<Input, object> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  handle({ kidId, token }: Input): Promise<object> {
    return talkOverview(this.deps, kidId, this.deps.ibis.talk(token, kidId).page());
  }
}
