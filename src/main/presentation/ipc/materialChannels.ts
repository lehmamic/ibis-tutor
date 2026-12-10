import type { Mediator } from '../../application/abstractions/Mediator.ts';
import { AddMaterialTextCommand } from '../../application/material/commands/AddMaterialText.ts';
import { CorrectMaterialCommand } from '../../application/material/commands/CorrectMaterial.ts';
import { MakeExercisesCommand } from '../../application/material/commands/MakeExercises.ts';
import { UploadMaterialCommand } from '../../application/material/commands/UploadMaterial.ts';
import { WithdrawMaterialCommand } from '../../application/material/commands/WithdrawMaterial.ts';
import { GetMaterialOverviewQuery } from '../../application/material/queries/GetMaterialOverview.ts';
import { ListInboxQuery } from '../../application/material/queries/ListInbox.ts';
import { ListMaterialQuery } from '../../application/material/queries/ListMaterial.ts';
import { id, type Register, sendFromWindow } from './channels.ts';

export function registerMaterialChannels(register: Register, mediator: Mediator): void {
  register('material:upload', (kidId, files, context) =>
    mediator.send(UploadMaterialCommand, { kidId: id(kidId), files, context }),
  );
  register('material:text', (kidId, text, context) =>
    sendFromWindow(mediator, AddMaterialTextCommand, { kidId, text, context }),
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
}
