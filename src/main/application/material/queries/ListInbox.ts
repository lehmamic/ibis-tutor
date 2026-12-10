import { z } from 'zod';

import { jobActions } from '../../../domain/material/jobActions.ts';
import { newSubjectName } from '../../../domain/material/newSubjectName.ts';
import type { InboxJob } from '../../../domain/material/types.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import type { MaterialDeps } from '../MaterialDeps.ts';

const schema = z.object({ kidId });
type Input = z.output<typeof schema>;

export const ListInboxQuery = defineQuery<InboxJob[]>()('ListInbox', schema);

export class ListInboxQueryHandler implements RequestHandler<Input, InboxJob[]> {
  private readonly deps: MaterialDeps;

  constructor(deps: MaterialDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<InboxJob[]> {
    const adults = this.deps.mode.isAdults();
    return (await this.deps.jobs.readAll(input.kidId)).map((job) => ({
      ...job,
      newSubject: newSubjectName(job),
      actions: jobActions(job, adults),
    }));
  }
}
