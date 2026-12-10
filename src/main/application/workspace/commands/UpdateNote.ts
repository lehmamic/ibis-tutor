import { z } from 'zod';

import { NOTE_LENGTH } from '../../../domain/workspace/NoteBook.ts';
import type { Note } from '../../../domain/workspace/types.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, requiredText, text, token } from '../../schemas.ts';
import type { WorkspaceDeps } from '../WorkspaceDeps.ts';

export const updateNoteArgs = { noteId: requiredText(60), text: text(NOTE_LENGTH) };

const schema = z.object({ kidId, token, ...updateNoteArgs });
type Input = z.output<typeof schema>;

export const UpdateNoteCommand = defineCommand<Note>()('UpdateNote', schema);

export class UpdateNoteCommandHandler implements RequestHandler<Input, Note> {
  private readonly deps: Pick<WorkspaceDeps, 'notes' | 'clock'>;

  constructor(deps: Pick<WorkspaceDeps, 'notes' | 'clock'>) {
    this.deps = deps;
  }

  async handle({ kidId, noteId, text }: Input): Promise<Note> {
    return (await this.deps.notes.load(kidId)).update(noteId, text, this.deps.clock.now(), 'ibis');
  }
}
