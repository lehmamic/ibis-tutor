// OpenWorksheet.ts – Opens the PDF of a sheet with the computer's own program. Changes nothing.
import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import type { WorksheetDeps } from '../WorksheetDeps.ts';

const schema = z.object({ kidId, sheetId: z.string().regex(/^ws-[a-z0-9-]+$/, 'a worksheet id looks like ws-…') });
type Input = z.output<typeof schema>;

export const OpenWorksheetCommand = defineCommand<true>()('OpenWorksheet', schema);

export class OpenWorksheetCommandHandler implements RequestHandler<Input, true> {
  private readonly deps: Pick<WorksheetDeps, 'files' | 'opener'>;

  constructor(deps: Pick<WorksheetDeps, 'files' | 'opener'>) {
    this.deps = deps;
  }

  handle(input: Input): Promise<true> {
    this.deps.opener.open(this.deps.files.pdfPath(input.kidId, input.sheetId));
    return Promise.resolve(true);
  }
}
