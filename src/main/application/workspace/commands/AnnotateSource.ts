import { z } from 'zod';

import { PURPOSE_LENGTH } from '../../../domain/workspace/SourceNotes.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, requiredText, text, token } from '../../schemas.ts';
import { setPurpose } from '../setPurpose.ts';
import type { WorkspaceDeps } from '../WorkspaceDeps.ts';

export const annotateSourceArgs = { materialId: requiredText(60), purpose: text(PURPOSE_LENGTH) };

const schema = z.object({ kidId, token, ...annotateSourceArgs });
type Input = z.output<typeof schema>;

export const AnnotateSourceCommand = defineCommand<string>()('AnnotateSource', schema);

export class AnnotateSourceCommandHandler implements RequestHandler<Input, string> {
  private readonly deps: WorkspaceDeps;

  constructor(deps: WorkspaceDeps) {
    this.deps = deps;
  }

  async handle({ kidId, materialId, purpose }: Input): Promise<string> {
    const saved = await setPurpose(this.deps, kidId, materialId, purpose);
    return saved ? 'Saved.' : 'The line is removed.';
  }
}
