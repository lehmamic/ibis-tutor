import { z } from 'zod';

import { PURPOSE_LENGTH } from '../../../domain/workspace/SourceNotes.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, requiredText, text } from '../../schemas.ts';
import { setPurpose } from '../setPurpose.ts';
import type { WorkspaceDeps } from '../WorkspaceDeps.ts';

const schema = z.object({ kidId, materialId: requiredText(60), purpose: text(PURPOSE_LENGTH) });
type Input = z.output<typeof schema>;

export const SetSourcePurposeCommand = defineCommand<string>()('SetSourcePurpose', schema, { access: 'parents' });

export class SetSourcePurposeCommandHandler implements RequestHandler<Input, string> {
  private readonly deps: WorkspaceDeps;

  constructor(deps: WorkspaceDeps) {
    this.deps = deps;
  }

  handle({ kidId, materialId, purpose }: Input): Promise<string> {
    return setPurpose(this.deps, kidId, materialId, purpose);
  }
}
