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
  private readonly deps: Pick<WorksheetDeps, 'worksheets' | 'files'>;

  constructor(deps: Pick<WorksheetDeps, 'worksheets' | 'files'>) {
    this.deps = deps;
  }

  async handle({ kidId, sheetId, error }: Input): Promise<true> {
    const sheet = await this.deps.worksheets.load(kidId, sheetId);
    if (!sheet) return true;
    const { dropped } = sheet.checkFailed(error);
    if (dropped.length) this.deps.files.removeScans(kidId, dropped);
    return true;
  }
}
