import { z } from 'zod';

import { NOTE_LENGTH } from '../../../domain/workspace/NoteBook.ts';
import type { Note } from '../../../domain/workspace/types.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { filledText, kidId, text } from '../../schemas.ts';
import { knownSubject } from '../workspace.ts';
import type { WorkspaceDeps } from '../WorkspaceDeps.ts';

const schema = z.object({ kidId, noteId: filledText(60), subjectId: filledText(20), text: text(NOTE_LENGTH) });
type Input = z.output<typeof schema>;

export const SaveNoteCommand = defineCommand<Note>()('SaveNote', schema, { access: 'parents' });

export class SaveNoteCommandHandler implements RequestHandler<Input, Note> {
  private readonly deps: WorkspaceDeps;

  constructor(deps: WorkspaceDeps) {
    this.deps = deps;
  }

  async handle({ kidId, noteId, subjectId, text }: Input): Promise<Note> {
    const notes = await this.deps.notes.load(kidId);
    if (noteId) return notes.update(noteId, text, this.deps.clock.now(), 'parents');
    const subject = subjectId ? (await knownSubject(this.deps, kidId, subjectId)).id : undefined;
    return notes.add(subject, text, 'parents', { id: this.deps.ids.newId('note'), now: this.deps.clock.now() });
  }
}
