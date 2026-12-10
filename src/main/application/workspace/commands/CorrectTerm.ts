import { z } from 'zod';

import type { GlossaryTerm } from '../../../domain/workspace/types.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, requiredText } from '../../schemas.ts';
import { updateTerm } from '../updateTerm.ts';
import type { WorkspaceDeps } from '../WorkspaceDeps.ts';
import { termChange } from './UpdateTerm.ts';

const schema = z.object({ kidId, termId: requiredText(60), remove: z.boolean().optional(), ...termChange });
type Input = z.output<typeof schema>;

export const CorrectTermCommand = defineCommand<GlossaryTerm | null>()('CorrectTerm', schema, { access: 'parents' });

export class CorrectTermCommandHandler implements RequestHandler<Input, GlossaryTerm | null> {
  private readonly deps: WorkspaceDeps;

  constructor(deps: WorkspaceDeps) {
    this.deps = deps;
  }

  async handle({ kidId, termId, remove, term, definition, avoid, evidence }: Input): Promise<GlossaryTerm | null> {
    if (!remove) return updateTerm(this.deps, kidId, termId, { term, definition, avoid, evidence });
    (await this.deps.glossary.load(kidId)).remove(termId);
    return null;
  }
}
