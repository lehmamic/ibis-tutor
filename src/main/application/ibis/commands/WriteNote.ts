// WriteNote.ts – Ibis' tool note: 2–3 lines into its journal for the next conversation.
import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, token, toolArgs } from '../../schemas.ts';
import type { IbisDeps } from '../IbisDeps.ts';

const schema = z.object({ kidId, token, args: toolArgs<{ text: string }>() });
type Input = z.output<typeof schema>;

// No UnitOfWork: the note goes into Ibis' journal (journal.jsonl, Ibis' own memory, appended at once), not into
// the kid's learning data.
export const WriteNoteCommand = defineCommand<string>()('WriteNote', schema, { unitOfWork: false });

export class WriteNoteCommandHandler implements RequestHandler<Input, string> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  handle(input: Input): Promise<string> {
    return Promise.resolve(this.deps.ibis.talk(input.token, input.kidId).note(input.args.text));
  }
}
