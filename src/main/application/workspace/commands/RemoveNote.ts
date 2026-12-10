import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, requiredText } from '../../schemas.ts';
import type { WorkspaceDeps } from '../WorkspaceDeps.ts';

const schema = z.object({ kidId, noteId: requiredText(60) });
type Input = z.output<typeof schema>;

export const RemoveNoteCommand = defineCommand()('RemoveNote', schema, { access: 'parents' });

export class RemoveNoteCommandHandler implements RequestHandler<Input, void> {
  private readonly deps: Pick<WorkspaceDeps, 'notes'>;

  constructor(deps: Pick<WorkspaceDeps, 'notes'>) {
    this.deps = deps;
  }

  async handle({ kidId, noteId }: Input): Promise<void> {
    (await this.deps.notes.load(kidId)).remove(noteId);
  }
}
