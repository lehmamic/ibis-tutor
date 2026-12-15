import { z } from 'zod';

import { KidError } from '../../../domain/KidError.ts';
import { findFor } from '../../../domain/material/findView.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { JOB_ID } from '../../jobs/jobSchemas.ts';
import { kidId } from '../../schemas.ts';
import type { SourceDeps } from '../SourceDeps.ts';

export const ONLY_PARENTS_OPEN = 'Diese Seite dürfen nur die Eltern öffnen.';

const schema = z.object({ kidId, jobId: JOB_ID });
type Input = z.output<typeof schema>;

export const OpenFindCommand = defineCommand<true>()('OpenFind', schema);

type Deps = Pick<SourceDeps, 'jobs' | 'actor' | 'pages'>;

// Why the main process checks again: the window could ask for any job, and only the rule decides who may open it.
export class OpenFindCommandHandler implements RequestHandler<Input, true> {
  private readonly deps: Deps;

  constructor(deps: Deps) {
    this.deps = deps;
  }

  async handle({ kidId, jobId }: Input): Promise<true> {
    const job = await this.deps.jobs.read(kidId, jobId);
    if (job?.kind !== 'source') throw new KidError('Diesen Fund gibt es nicht mehr.');
    const url = findFor(job, { parents: this.deps.actor.parentsPresent() })?.url;
    if (!url) throw new KidError(ONLY_PARENTS_OPEN);
    await this.deps.pages.openWebPage(url);
    return true;
  }
}
