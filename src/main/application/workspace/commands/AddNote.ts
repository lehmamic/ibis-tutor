import { z } from 'zod';

import { NOTE_LENGTH } from '../../../domain/workspace/NoteBook.ts';
import type { Note } from '../../../domain/workspace/types.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { filledText, kidId, text, token } from '../../schemas.ts';
import { knownSubject } from '../workspace.ts';
import type { WorkspaceDeps } from '../WorkspaceDeps.ts';

export const addNoteArgs = { text: text(NOTE_LENGTH), subjectId: filledText(20) };

const schema = z.object({ kidId, token, ...addNoteArgs });
type Input = z.output<typeof schema>;

export const AddNoteCommand = defineCommand<Note>()('AddNote', schema);

export class AddNoteCommandHandler implements RequestHandler<Input, Note> {
  private readonly deps: WorkspaceDeps;

  constructor(deps: WorkspaceDeps) {
    this.deps = deps;
  }

  async handle({ kidId, text, subjectId }: Input): Promise<Note> {
    const subject = subjectId ? (await knownSubject(this.deps, kidId, subjectId)).id : undefined;
    const fresh = { id: this.deps.ids.newId('note'), now: this.deps.clock.now() };
    return (await this.deps.notes.load(kidId)).add(subject, text, 'ibis', fresh);
  }
}
