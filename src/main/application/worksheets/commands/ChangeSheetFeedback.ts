import { z } from 'zod';

import { NOTE_LENGTH } from '../../../domain/workspace/NoteBook.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, requiredText, text } from '../../schemas.ts';
import type { WorksheetDeps } from '../WorksheetDeps.ts';

const schema = z.object({ kidId, noteId: requiredText(60), text: text(NOTE_LENGTH) });
type Input = z.output<typeof schema>;

export const ChangeSheetFeedbackCommand = defineCommand<true>()('ChangeSheetFeedback', schema);

export class ChangeSheetFeedbackCommandHandler implements RequestHandler<Input, true> {
  private readonly deps: Pick<WorksheetDeps, 'notes' | 'clock'>;

  constructor(deps: Pick<WorksheetDeps, 'notes' | 'clock'>) {
    this.deps = deps;
  }

  async handle({ kidId, noteId, text }: Input): Promise<true> {
    (await this.deps.notes.load(kidId)).changeFeedback(noteId, text, this.deps.clock.now());
    return true;
  }
}
