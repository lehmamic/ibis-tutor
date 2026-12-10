import { z } from 'zod';

import { DEFINITION_LENGTH, EVIDENCE_LENGTH, TERM_LENGTH } from '../../../domain/workspace/Glossary.ts';
import type { GlossaryTerm } from '../../../domain/workspace/types.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, list, requiredText, text, token } from '../../schemas.ts';
import { knownSubject, vocabulary } from '../workspace.ts';
import type { WorkspaceDeps } from '../WorkspaceDeps.ts';

export const addTermArgs = {
  subjectId: requiredText(20),
  term: text(TERM_LENGTH),
  definition: text(DEFINITION_LENGTH),
  avoid: list(5, 40),
  evidence: text(EVIDENCE_LENGTH),
};

const schema = z.object({ kidId, token, ...addTermArgs });
type Input = z.output<typeof schema>;

export const AddTermCommand = defineCommand<GlossaryTerm>()('AddTerm', schema);

export class AddTermCommandHandler implements RequestHandler<Input, GlossaryTerm> {
  private readonly deps: WorkspaceDeps;

  constructor(deps: WorkspaceDeps) {
    this.deps = deps;
  }

  async handle({ kidId, subjectId, ...term }: Input): Promise<GlossaryTerm> {
    const subject = await knownSubject(this.deps, kidId, subjectId);
    const words = await vocabulary(this.deps, kidId, subject.id);
    const fresh = { id: this.deps.ids.newId('gl'), now: this.deps.clock.now() };
    return (await this.deps.glossary.load(kidId)).add(subject.id, term, fresh, words);
  }
}
