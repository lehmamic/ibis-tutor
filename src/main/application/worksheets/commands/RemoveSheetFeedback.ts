import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, requiredText } from '../../schemas.ts';
import type { WorksheetDeps } from '../WorksheetDeps.ts';

const schema = z.object({ kidId, noteId: requiredText(60) });
type Input = z.output<typeof schema>;

export const RemoveSheetFeedbackCommand = defineCommand<true>()('RemoveSheetFeedback', schema);

export class RemoveSheetFeedbackCommandHandler implements RequestHandler<Input, true> {
  private readonly deps: Pick<WorksheetDeps, 'notes'>;

  constructor(deps: Pick<WorksheetDeps, 'notes'>) {
    this.deps = deps;
  }

  async handle({ kidId, noteId }: Input): Promise<true> {
    (await this.deps.notes.load(kidId)).removeFeedback(noteId);
    return true;
  }
}
