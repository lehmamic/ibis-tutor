import { z } from 'zod';

import { DEFINITION_LENGTH, EVIDENCE_LENGTH, TERM_LENGTH } from '../../../domain/workspace/Glossary.ts';
import type { GlossaryTerm } from '../../../domain/workspace/types.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, optionalList, optionalText, requiredText, token } from '../../schemas.ts';
import { updateTerm } from '../updateTerm.ts';
import type { WorkspaceDeps } from '../WorkspaceDeps.ts';

export const termChange = {
  term: optionalText(TERM_LENGTH),
  definition: optionalText(DEFINITION_LENGTH),
  avoid: optionalList(5, 40),
  evidence: optionalText(EVIDENCE_LENGTH),
};

export const updateTermArgs = { termId: requiredText(60), ...termChange };

const schema = z.object({ kidId, token, ...updateTermArgs });
type Input = z.output<typeof schema>;

export const UpdateTermCommand = defineCommand<GlossaryTerm>()('UpdateTerm', schema);

export class UpdateTermCommandHandler implements RequestHandler<Input, GlossaryTerm> {
  private readonly deps: WorkspaceDeps;

  constructor(deps: WorkspaceDeps) {
    this.deps = deps;
  }

  handle({ kidId, termId, term, definition, avoid, evidence }: Input): Promise<GlossaryTerm> {
    return updateTerm(this.deps, kidId, termId, { term, definition, avoid, evidence });
  }
}
