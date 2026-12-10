import { z } from 'zod';

import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, requiredText, token } from '../../schemas.ts';
import { knownSubject, subjectSources } from '../workspace.ts';
import type { WorkspaceDeps } from '../WorkspaceDeps.ts';

export const listSourcesArgs = { subjectId: requiredText(20) };

const schema = z.object({ kidId, token, ...listSourcesArgs });
type Input = z.output<typeof schema>;

type Sources = Awaited<ReturnType<typeof subjectSources>>;

export const ListSourcesQuery = defineQuery<Sources>()('ListSources', schema);

export class ListSourcesQueryHandler implements RequestHandler<Input, Sources> {
  private readonly deps: WorkspaceDeps;

  constructor(deps: WorkspaceDeps) {
    this.deps = deps;
  }

  async handle({ kidId, subjectId }: Input): Promise<Sources> {
    const subject = await knownSubject(this.deps, kidId, subjectId);
    return subjectSources(this.deps, kidId, subject.id);
  }
}
