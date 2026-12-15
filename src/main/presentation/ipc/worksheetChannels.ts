import type { Mediator } from '../../application/abstractions/Mediator.ts';
import { CreateWorksheetCommand } from '../../application/worksheets/commands/CreateWorksheet.ts';
import { OpenWorksheetCommand } from '../../application/worksheets/commands/OpenWorksheet.ts';
import { ReturnWorksheetCommand } from '../../application/worksheets/commands/ReturnWorksheet.ts';
import { ListWorksheetsQuery } from '../../application/worksheets/queries/ListWorksheets.ts';
import { fields, id, type Register } from './channels.ts';

export function registerWorksheetChannels(register: Register, mediator: Mediator): void {
  register('worksheets:create', (kidId, input) =>
    mediator.send(CreateWorksheetCommand, { ...fields(input), kidId: id(kidId) }),
  );
  register('worksheets:list', (kidId) => mediator.send(ListWorksheetsQuery, { kidId: id(kidId) }));
  register('worksheets:return', (kidId, sheetId, files) =>
    mediator.send(ReturnWorksheetCommand, {
      kidId: id(kidId),
      sheetId: String(sheetId),
      files: (Array.isArray(files) ? files : [files]) as never,
    }),
  );
  register('worksheets:open', (kidId, sheetId) =>
    mediator.send(OpenWorksheetCommand, { kidId: id(kidId), sheetId: String(sheetId) }),
  );
}
