import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, token } from '../../schemas.ts';
import { clip } from '../clip.ts';
import type { IbisDeps } from '../IbisDeps.ts';

export const writeNoteArgs = { text: z.string() };

const schema = z.object({ kidId, token, args: z.object(writeNoteArgs) });
type Input = z.output<typeof schema>;

// Why no UnitOfWork: the note goes into Ibis' journal (journal.jsonl, Ibis' own memory, appended at once), not into
// the kid's learning data.
export const WriteNoteCommand = defineCommand<string>()('WriteNote', schema, { unitOfWork: false });

export class WriteNoteCommandHandler implements RequestHandler<Input, string> {
  private readonly deps: Pick<IbisDeps, 'ibis' | 'journal'>;

  constructor(deps: Pick<IbisDeps, 'ibis' | 'journal'>) {
    this.deps = deps;
  }

  async handle({ kidId, token, args }: Input): Promise<string> {
    const talk = this.deps.ibis.talk(token, kidId);
    const text = clip(args.text, 500);
    if (!text) throw new Error('Empty note.');
    await this.deps.journal.append(kidId, { kind: 'talk', text });
    await talk.noted();
    return 'Saved in the journal.';
  }
}
