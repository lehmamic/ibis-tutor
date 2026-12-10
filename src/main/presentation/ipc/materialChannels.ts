// materialChannels.ts – The material:*, exercises:make and inbox:list|retry channels of the window, and the
// worksheets:* channels. Each one only sends its request; Claude works in the background.
import type { Mediator } from '../../application/abstractions/Mediator.ts';
import { AddMaterialTextCommand } from '../../application/material/commands/AddMaterialText.ts';
import { CorrectMaterialCommand } from '../../application/material/commands/CorrectMaterial.ts';
import { MakeExercisesCommand } from '../../application/material/commands/MakeExercises.ts';
import { RetryJobCommand } from '../../application/material/commands/RetryJob.ts';
import { UploadMaterialCommand } from '../../application/material/commands/UploadMaterial.ts';
import { WithdrawMaterialCommand } from '../../application/material/commands/WithdrawMaterial.ts';
import { GetMaterialOverviewQuery } from '../../application/material/queries/GetMaterialOverview.ts';
import { ListInboxQuery } from '../../application/material/queries/ListInbox.ts';
import { ListMaterialQuery } from '../../application/material/queries/ListMaterial.ts';
import { CreateWorksheetCommand } from '../../application/worksheets/commands/CreateWorksheet.ts';
import { OpenWorksheetCommand } from '../../application/worksheets/commands/OpenWorksheet.ts';
import { ReturnWorksheetCommand } from '../../application/worksheets/commands/ReturnWorksheet.ts';
import { ListWorksheetsQuery } from '../../application/worksheets/queries/ListWorksheets.ts';
import { fields, id, type Register } from './channels.ts';

const MAX_TEXT = 4000;

export function registerMaterialChannels(register: Register, mediator: Mediator): void {
  register('material:upload', (kidId, files, context) =>
    mediator.send(UploadMaterialCommand, { kidId: id(kidId), files, context }),
  );
  register('material:text', (kidId, text, context) =>
    mediator.send(AddMaterialTextCommand, {
      kidId: id(kidId),
      text: String(text ?? '')
        .trim()
        .slice(0, MAX_TEXT),
      context,
    }),
  );
  register('material:correct', (kidId, materialId, change) =>
    mediator.send(CorrectMaterialCommand, { kidId: id(kidId), materialId, change }),
  );
  register('material:overview', (kidId) => mediator.send(GetMaterialOverviewQuery, { kidId: id(kidId) }));
  register('material:list', (kidId) => mediator.send(ListMaterialQuery, { kidId: id(kidId) }));
  register('material:withdraw', (kidId, materialId) =>
    mediator.send(WithdrawMaterialCommand, { kidId: id(kidId), materialId }),
  );
  register('exercises:make', (kidId, subjectId, topicId) =>
    mediator.send(MakeExercisesCommand, { kidId: id(kidId), subjectId, topicId }),
  );
  register('inbox:list', (kidId) => mediator.send(ListInboxQuery, { kidId: id(kidId) }));
  register('inbox:retry', (kidId, jobId) => mediator.send(RetryJobCommand, { kidId: id(kidId), jobId: String(jobId) }));

  register('worksheets:create', (kidId, input) =>
    mediator.send(CreateWorksheetCommand, { ...fields(input), kidId: id(kidId) }),
  );
  register('worksheets:list', (kidId) => mediator.send(ListWorksheetsQuery, { kidId: id(kidId) }));
  register('worksheets:return', (kidId, sheetId, file) =>
    mediator.send(ReturnWorksheetCommand, { kidId: id(kidId), sheetId: String(sheetId), file }),
  );
  register('worksheets:open', (kidId, sheetId) =>
    mediator.send(OpenWorksheetCommand, { kidId: id(kidId), sheetId: String(sheetId) }),
  );
}
