// FailWorksheetCheck.ts – The check of a returned sheet did not work (wrong sheet, unreadable photo, no Claude): the
// kid may give the sheet back again, and Ibis hears why. Sent by the job that checks the sheet.
import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import type { WorksheetDeps } from '../WorksheetDeps.ts';

const schema = z.object({
  kidId,
  sheetId: z.string().regex(/^ws-[a-z0-9-]+$/),
  error: z.string().transform((e) => e.slice(0, 300)),
});
type Input = z.output<typeof schema>;

export const FailWorksheetCheckCommand = defineCommand<true>()('FailWorksheetCheck', schema);

export class FailWorksheetCheckCommandHandler implements RequestHandler<Input, true> {
  private readonly deps: Pick<WorksheetDeps, 'worksheets'>;

  constructor(deps: Pick<WorksheetDeps, 'worksheets'>) {
    this.deps = deps;
  }

  async handle({ kidId, sheetId, error }: Input): Promise<true> {
    (await this.deps.worksheets.load(kidId, sheetId))?.checkFailed(error);
    return true;
  }
}
