// ListSessions.ts – The last practice sessions of a kid (newest first).
import { z } from "zod";
import { defineQuery, type RequestHandler } from "../../abstractions/Mediator.ts";
import type { Session } from "../../../../shared/views/kids.ts";
import type { KidDeps } from "../KidDeps.ts";
import { kidId } from "../../schemas.ts";

const schema = z.object({ kidId });
type Input = z.output<typeof schema>;

export const ListSessionsQuery = defineQuery<Session[]>()("ListSessions", schema);

export class ListSessionsQueryHandler implements RequestHandler<Input, Session[]> {
  private readonly deps: KidDeps;

  constructor(deps: KidDeps) {
    this.deps = deps;
  }

  handle(input: Input): Promise<Session[]> {
    return this.deps.kids.recentSessions(input.kidId);
  }
}
