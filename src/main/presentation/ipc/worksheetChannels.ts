import type { Mediator } from '../../application/abstractions/Mediator.ts';
import { AddWorksheetPhotosCommand } from '../../application/worksheets/commands/AddWorksheetPhotos.ts';
import { CorrectWorksheetReadingCommand } from '../../application/worksheets/commands/CorrectWorksheetReading.ts';
import { CreateWorksheetCommand } from '../../application/worksheets/commands/CreateWorksheet.ts';
import { OpenWorksheetCommand } from '../../application/worksheets/commands/OpenWorksheet.ts';
import { RemoveWorksheetCommand } from '../../application/worksheets/commands/RemoveWorksheet.ts';
import { ReturnWorksheetCommand } from '../../application/worksheets/commands/ReturnWorksheet.ts';
import { GetWorksheetResultQuery } from '../../application/worksheets/queries/GetWorksheetResult.ts';
import { ListWorksheetsQuery } from '../../application/worksheets/queries/ListWorksheets.ts';
import { fields, id, type Register, sendFromWindow } from './channels.ts';

const photos = (files: unknown) => (Array.isArray(files) ? files : [files]) as never;

export function registerWorksheetChannels(register: Register, mediator: Mediator): void {
  register('worksheets:create', (kidId, input) =>
    mediator.send(CreateWorksheetCommand, { ...fields(input), kidId: id(kidId) }),
  );
  register('worksheets:list', (kidId) => mediator.send(ListWorksheetsQuery, { kidId: id(kidId) }));
  register('worksheets:return', (kidId, sheetId, files) =>
    mediator.send(ReturnWorksheetCommand, { kidId: id(kidId), sheetId: String(sheetId), files: photos(files) }),
  );
  register('worksheets:addPhotos', (kidId, sheetId, files) =>
    mediator.send(AddWorksheetPhotosCommand, { kidId: id(kidId), sheetId: String(sheetId), files: photos(files) }),
  );
  register('worksheets:open', (kidId, sheetId, what) =>
    mediator.send(OpenWorksheetCommand, { ...fields(what), kidId: id(kidId), sheetId: String(sheetId) }),
  );
  register('worksheets:remove', (kidId, sheetId) =>
    mediator.send(RemoveWorksheetCommand, { kidId: id(kidId), sheetId: String(sheetId) }),
  );
  register('worksheets:result', (kidId, sheetId) =>
    mediator.send(GetWorksheetResultQuery, { kidId: id(kidId), sheetId: String(sheetId) }),
  );
  register('worksheets:correct', (kidId, sheetId, n, read) =>
    sendFromWindow(mediator, CorrectWorksheetReadingCommand, { kidId, sheetId, n, read }),
  );
}
