import { z } from 'zod';

import { KidError } from '../../../domain/KidError.ts';
import { READ_LENGTH } from '../../../domain/worksheets/Worksheet.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import { countSheetTasks } from '../countSheetTasks.ts';
import { SHEET_ID } from '../sheetSchemas.ts';
import type { WorksheetDeps } from '../WorksheetDeps.ts';

const schema = z.object({
  kidId,
  sheetId: SHEET_ID,
  n: z.number().int().min(1),
  read: z.string().max(READ_LENGTH * 4),
});
type Input = z.output<typeof schema>;

export const CorrectWorksheetReadingCommand = defineCommand<{ correct: boolean }>()('CorrectWorksheetReading', schema, {
  profileLock: true,
});

export class CorrectWorksheetReadingCommandHandler implements RequestHandler<Input, { correct: boolean }> {
  private readonly deps: WorksheetDeps;

  constructor(deps: WorksheetDeps) {
    this.deps = deps;
  }

  async handle({ kidId, sheetId, n, read }: Input): Promise<{ correct: boolean }> {
    const sheet = await this.deps.worksheets.load(kidId, sheetId);
    if (!sheet?.isChecked) throw new KidError('Dieses Blatt ist noch nicht geprüft.');
    const task = sheet.correctReading(n, read);
    await countSheetTasks(this.deps, kidId, sheet, [task], `${sheetId}#${n}`);
    return { correct: task.correct };
  }
}
