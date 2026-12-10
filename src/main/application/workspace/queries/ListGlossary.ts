import { z } from 'zod';

import type { GlossaryTerm } from '../../../domain/workspace/types.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, requiredText, token } from '../../schemas.ts';
import { knownSubject } from '../workspace.ts';
import type { WorkspaceDeps } from '../WorkspaceDeps.ts';

export const listGlossaryArgs = { subjectId: requiredText(20) };

const schema = z.object({ kidId, token, ...listGlossaryArgs });
type Input = z.output<typeof schema>;

export const ListGlossaryQuery = defineQuery<GlossaryTerm[]>()('ListGlossary', schema);

export class ListGlossaryQueryHandler implements RequestHandler<Input, GlossaryTerm[]> {
  private readonly deps: WorkspaceDeps;

  constructor(deps: WorkspaceDeps) {
    this.deps = deps;
  }

  async handle({ kidId, subjectId }: Input): Promise<GlossaryTerm[]> {
    const subject = await knownSubject(this.deps, kidId, subjectId);
    return (await this.deps.glossary.read(kidId)).list(subject.id);
  }
}
