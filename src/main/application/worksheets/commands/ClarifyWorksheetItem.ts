// ClarifyWorksheetItem.ts – After a check with unsure items Ibis asked the kid what was written at task n (resolve_unsure): the item
// counts now, in the sheet's session and, when right, in the stars. Ibis' own action: no news for Ibis.
import { z } from 'zod';

import { starsFor } from '../../../domain/practice/Practice.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import type { WorksheetDeps } from '../WorksheetDeps.ts';

const schema = z.object({
  kidId,
  worksheetId: z.string().regex(/^ws-[a-z0-9-]+$/, 'a worksheet id looks like ws-…'),
  n: z.number().int().min(1),
  correct: z.boolean(),
});
type Input = z.output<typeof schema>;

export const ClarifyWorksheetItemCommand = defineCommand<string>()('ClarifyWorksheetItem', schema, {
  profileLock: true,
});

export class ClarifyWorksheetItemCommandHandler implements RequestHandler<Input, string> {
  private readonly deps: WorksheetDeps;

  constructor(deps: WorksheetDeps) {
    this.deps = deps;
  }

  async handle({ kidId, worksheetId, n, correct }: Input): Promise<string> {
    const sheet = await this.deps.worksheets.load(kidId, worksheetId);
    if (!sheet) throw new Error('Unknown or unchecked worksheet: ' + worksheetId);
    const task = sheet.clarify(n, correct);
    const file = sheet.state.sessionFile;
    const counted = !!file && (await this.deps.files.addToSession(kidId, file, task, starsFor(1)));
    if (counted && correct)
      (await this.deps.progress.load(kidId)).record(
        { stars: starsFor(1), total: 0, correct: 0 },
        this.deps.clock.today(),
      );
    return `Task ${n} counts as ${correct ? 'right' : 'wrong'} now.`;
  }
}
