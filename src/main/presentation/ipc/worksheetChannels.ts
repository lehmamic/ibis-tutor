import type { Mediator } from '../../application/abstractions/Mediator.ts';
import { AddWorksheetPhotosCommand } from '../../application/worksheets/commands/AddWorksheetPhotos.ts';
import { ChangeSheetFeedbackCommand } from '../../application/worksheets/commands/ChangeSheetFeedback.ts';
import { CorrectWorksheetReadingCommand } from '../../application/worksheets/commands/CorrectWorksheetReading.ts';
import { CreateWorksheetCommand } from '../../application/worksheets/commands/CreateWorksheet.ts';
import { GiveSheetFeedbackCommand } from '../../application/worksheets/commands/GiveSheetFeedback.ts';
import { OpenWorksheetCommand } from '../../application/worksheets/commands/OpenWorksheet.ts';
import { RemoveSheetFeedbackCommand } from '../../application/worksheets/commands/RemoveSheetFeedback.ts';
import { RemoveWorksheetCommand } from '../../application/worksheets/commands/RemoveWorksheet.ts';
import { ReturnWorksheetCommand } from '../../application/worksheets/commands/ReturnWorksheet.ts';
import { GetWorksheetResultQuery } from '../../application/worksheets/queries/GetWorksheetResult.ts';
import { ListSheetFeedbackQuery } from '../../application/worksheets/queries/ListSheetFeedback.ts';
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
  register('worksheets:feedback', (kidId, sheetId, feedback) =>
    mediator.send(GiveSheetFeedbackCommand, {
      ...fields(feedback),
      kidId: id(kidId),
      sheetId: String(sheetId),
    } as never),
  );
  register('worksheets:feedbackList', (kidId, subjectId, topicId) =>
    mediator.send(ListSheetFeedbackQuery, { kidId: id(kidId), subjectId: String(subjectId), topicId }),
  );
  register('worksheets:feedbackChange', (kidId, noteId, text) =>
    mediator.send(ChangeSheetFeedbackCommand, { kidId: id(kidId), noteId: String(noteId), text }),
  );
  register('worksheets:feedbackRemove', (kidId, noteId) =>
    mediator.send(RemoveSheetFeedbackCommand, { kidId: id(kidId), noteId: String(noteId) }),
  );
}
