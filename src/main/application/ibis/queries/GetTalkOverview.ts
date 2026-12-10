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

  async handle({ kidId, token }: Input): Promise<object> {
    const talk = this.deps.ibis.talk(token, kidId);
    const { overview, events } = await talkOverview(this.deps, kidId, talk.page());
    // Why only noted: the events are removed after the turn ended well (HandOverIbisEvents), not by this query.
    talk.eventsShown(events);
    return overview;
  }
}
