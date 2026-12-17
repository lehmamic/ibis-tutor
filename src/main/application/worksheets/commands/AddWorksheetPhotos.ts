import { z } from 'zod';

import { KidError } from '../../../domain/KidError.ts';
import { scansOf } from '../../../domain/worksheets/Worksheet.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import { queueSheetCheck } from '../queueSheetCheck.ts';
import { SHEET_ID, SHEET_PHOTO_LIST } from '../sheetSchemas.ts';
import type { WorksheetDeps } from '../WorksheetDeps.ts';

const schema = z.object({ kidId, sheetId: SHEET_ID, files: SHEET_PHOTO_LIST });
type Input = z.output<typeof schema>;

export const AddWorksheetPhotosCommand = defineCommand<true>()('AddWorksheetPhotos', schema, {
  contentLock: () => true,
});

export class AddWorksheetPhotosCommandHandler implements RequestHandler<Input, true> {
  private readonly deps: WorksheetDeps;

  constructor(deps: WorksheetDeps) {
    this.deps = deps;
  }

  async handle({ kidId, sheetId, files }: Input): Promise<true> {
    const sheet = await this.deps.worksheets.load(kidId, sheetId);
    if (!sheet) throw new KidError('Dieses Arbeitsblatt gibt es nicht.');
    const after = scansOf(sheet.state).length;
    const scans = files.map((file, i) => this.deps.files.addScan(kidId, sheetId, after + i + 1, file));
    sheet.addPages(scans);
    queueSheetCheck(this.deps, kidId, sheet, scans);
    return true;
  }
}
