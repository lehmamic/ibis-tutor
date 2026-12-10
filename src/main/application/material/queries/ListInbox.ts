// ListInbox.ts – Claude's jobs of a kid: running, waiting for approval, done.
import { z } from 'zod';

import type { Job } from '../../../domain/material/types.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import type { MaterialDeps } from '../MaterialDeps.ts';

const schema = z.object({ kidId });
type Input = z.output<typeof schema>;

export const ListInboxQuery = defineQuery<Job[]>()('ListInbox', schema);

export class ListInboxQueryHandler implements RequestHandler<Input, Job[]> {
  private readonly deps: MaterialDeps;

  constructor(deps: MaterialDeps) {
    this.deps = deps;
  }

  handle(input: Input): Promise<Job[]> {
    return this.deps.runner.inbox(input.kidId);
  }
}
