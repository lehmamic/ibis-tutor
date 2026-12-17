import { z } from 'zod';

import { KidError } from '../../../domain/KidError.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import { SHEET_ID } from '../sheetSchemas.ts';
import type { WorksheetDeps } from '../WorksheetDeps.ts';

const schema = z.object({ kidId, sheetId: SHEET_ID });
type Input = z.output<typeof schema>;

export const RemoveWorksheetCommand = defineCommand<true>()('RemoveWorksheet', schema, { contentLock: () => true });

// Why the session stays: what the kid learned from a checked sheet (stars, learning state) is not undone.
export class RemoveWorksheetCommandHandler implements RequestHandler<Input, true> {
  private readonly deps: Pick<WorksheetDeps, 'worksheets' | 'files'>;

  constructor(deps: Pick<WorksheetDeps, 'worksheets' | 'files'>) {
    this.deps = deps;
  }

  async handle({ kidId, sheetId }: Input): Promise<true> {
    const sheet = await this.deps.worksheets.load(kidId, sheetId);
    if (!sheet) throw new KidError('Dieses Arbeitsblatt gibt es nicht mehr.');
    sheet.ensureRemovable();
    this.deps.files.removeAll(kidId, sheet.state);
    this.deps.worksheets.remove(kidId, sheetId);
    return true;
  }
}
