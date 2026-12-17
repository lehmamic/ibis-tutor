import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, token } from '../../schemas.ts';
import { countSheetTasks } from '../countSheetTasks.ts';
import type { WorksheetDeps } from '../WorksheetDeps.ts';

export const clarifyItemArgs = {
  worksheetId: z.string().regex(/^ws-[a-z0-9-]+$/, 'a worksheet id looks like ws-…'),
  n: z.number().int().min(1),
  correct: z.boolean(),
};

const schema = z.object({ kidId, token: token.optional(), ...clarifyItemArgs });
type Input = z.output<typeof schema>;

export const ClarifyWorksheetItemCommand = defineCommand<string>()('ClarifyWorksheetItem', schema, {
  profileLock: true,
  ibisNews: true,
});

export class ClarifyWorksheetItemCommandHandler implements RequestHandler<Input, string> {
  private readonly deps: WorksheetDeps;

  constructor(deps: WorksheetDeps) {
    this.deps = deps;
  }

  async handle({ kidId, worksheetId, n, correct }: Input): Promise<string> {
    const sheet = await this.deps.worksheets.load(kidId, worksheetId);
    if (!sheet) throw new Error('Unknown or unchecked worksheet: ' + worksheetId);
    await countSheetTasks(this.deps, kidId, sheet, [sheet.clarify(n, correct)], `${sheet.state.id}#${n}`);
    return `Task ${n} counts as ${correct ? 'right' : 'wrong'} now.`;
  }
}
