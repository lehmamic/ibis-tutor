import { z } from 'zod';

import type { RecentSessionsView } from '../../../../shared/views/kids.ts';
import { rateOf, resultBand } from '../../../domain/progress/resultBand.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import type { KidDeps } from '../KidDeps.ts';

const SHOWN_SESSIONS = 12;

const schema = z.object({ kidId });
type Input = z.output<typeof schema>;

export const ListSessionsQuery = defineQuery<RecentSessionsView>()('ListSessions', schema);

export class ListSessionsQueryHandler implements RequestHandler<Input, RecentSessionsView> {
  private readonly deps: Pick<KidDeps, 'sessions'>;

  constructor(deps: Pick<KidDeps, 'sessions'>) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<RecentSessionsView> {
    const sessions = await this.deps.sessions.recent(input.kidId, SHOWN_SESSIONS);
    const right = sessions.reduce((n, s) => n + s.correct, 0);
    const total = sessions.reduce((n, s) => n + s.total, 0);
    return {
      sessions: sessions.map((s) => {
        const rate = rateOf(s.correct, s.total);
        return { ...s, band: rate === null ? null : resultBand(rate) };
      }),
      rate: rateOf(right, total),
    };
  }
}
