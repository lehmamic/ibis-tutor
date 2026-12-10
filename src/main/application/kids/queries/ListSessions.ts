import { z } from 'zod';

import type { Session } from '../../../domain/kids/types.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import type { KidDeps } from '../KidDeps.ts';

const RECENT_SESSIONS = 30;

const schema = z.object({ kidId });
type Input = z.output<typeof schema>;

export const ListSessionsQuery = defineQuery<Session[]>()('ListSessions', schema);

export class ListSessionsQueryHandler implements RequestHandler<Input, Session[]> {
  private readonly deps: Pick<KidDeps, 'sessions'>;

  constructor(deps: Pick<KidDeps, 'sessions'>) {
    this.deps = deps;
  }

  handle(input: Input): Promise<Session[]> {
    return this.deps.sessions.recent(input.kidId, RECENT_SESSIONS);
  }
}
