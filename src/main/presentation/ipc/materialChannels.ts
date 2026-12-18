import type { Mediator } from '../../application/abstractions/Mediator.ts';
import { AddMaterialTextCommand } from '../../application/material/commands/AddMaterialText.ts';
import { CorrectMaterialCommand } from '../../application/material/commands/CorrectMaterial.ts';
import { MakeExercisesCommand } from '../../application/material/commands/MakeExercises.ts';
import { RemoveMaterialFileCommand } from '../../application/material/commands/RemoveMaterialFile.ts';
import { ReplaceMaterialFileCommand } from '../../application/material/commands/ReplaceMaterialFile.ts';
import { ReportRepresentationMismatchCommand } from '../../application/material/commands/ReportRepresentationMismatch.ts';
import { UploadHomeworkCommand } from '../../application/material/commands/UploadHomework.ts';
import { UploadMaterialCommand } from '../../application/material/commands/UploadMaterial.ts';
import { WithdrawMaterialCommand } from '../../application/material/commands/WithdrawMaterial.ts';
import { GetMaterialOverviewQuery } from '../../application/material/queries/GetMaterialOverview.ts';
import { GetMaterialPreviewQuery } from '../../application/material/queries/GetMaterialPreview.ts';
import { ListInboxQuery } from '../../application/material/queries/ListInbox.ts';
import { ListMaterialQuery } from '../../application/material/queries/ListMaterial.ts';
import { GetRepresentationStatsQuery } from '../../application/representations/queries/GetRepresentationStats.ts';
import { GetTaskOriginalQuery } from '../../application/representations/queries/GetTaskOriginal.ts';
import { AddMaterialLinkCommand } from '../../application/sources/commands/AddMaterialLink.ts';
import { OpenFindCommand } from '../../application/sources/commands/OpenFind.ts';
import { id, type Register, sendFromWindow } from './channels.ts';

export function registerMaterialChannels(register: Register, mediator: Mediator): void {
  register('material:upload', (kidId, files, context) =>
    mediator.send(UploadMaterialCommand, { kidId: id(kidId), files, context }),
  );
  register('material:homework', (kidId, files, context, ask) =>
    mediator.send(UploadHomeworkCommand, { kidId: id(kidId), files, context, ask }),
  );
  register('material:text', (kidId, text, context) =>
    sendFromWindow(mediator, AddMaterialTextCommand, { kidId, text, context }),
  );
  register('material:correct', (kidId, materialId, change) =>
    mediator.send(CorrectMaterialCommand, { kidId: id(kidId), materialId, change }),
  );
  register('material:addLink', (kidId, url, context) => {
    const place = context && typeof context === 'object' ? (context as Record<string, unknown>) : {};
    return mediator.send(AddMaterialLinkCommand, {
      kidId: id(kidId),
      url,
      subjectId: String(place.subjectId ?? ''),
      topicId: place.topicId,
    });
  });
  register('material:openFind', (kidId, jobId) =>
    mediator.send(OpenFindCommand, { kidId: id(kidId), jobId: String(jobId) }),
  );
  register('material:overview', (kidId) => mediator.send(GetMaterialOverviewQuery, { kidId: id(kidId) }));
  register('material:list', (kidId) => mediator.send(ListMaterialQuery, { kidId: id(kidId) }));
  register('material:withdraw', (kidId, materialId) =>
    mediator.send(WithdrawMaterialCommand, { kidId: id(kidId), materialId }),
  );
  register('material:removeFile', (kidId, materialId, file) =>
    mediator.send(RemoveMaterialFileCommand, { kidId: id(kidId), materialId, file }),
  );
  register('material:replaceFile', (kidId, materialId, file, upload) =>
    mediator.send(ReplaceMaterialFileCommand, { kidId: id(kidId), materialId, file, upload }),
  );
  register('material:preview', (kidId, materialId, file) =>
    mediator.send(GetMaterialPreviewQuery, { kidId: id(kidId), materialId, file }),
  );
  register('exercises:make', (kidId, subjectId, topicId) =>
    mediator.send(MakeExercisesCommand, { kidId: id(kidId), subjectId, topicId }),
  );
  register('inbox:list', (kidId) => mediator.send(ListInboxQuery, { kidId: id(kidId) }));
  register('representation:mismatch', (kidId, taskId, by, photo) =>
    sendFromWindow(mediator, ReportRepresentationMismatchCommand, { kidId, taskId, by, photo }),
  );
  register('representation:original', (kidId, taskId) =>
    sendFromWindow(mediator, GetTaskOriginalQuery, { kidId, taskId }),
  );
  register('representation:stats', () => mediator.send(GetRepresentationStatsQuery, {}));
}
