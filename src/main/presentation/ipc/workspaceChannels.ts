import type { Mediator } from '../../application/abstractions/Mediator.ts';
import { CorrectLearningRecordCommand } from '../../application/records/commands/CorrectLearningRecord.ts';
import { CloseGapCommand } from '../../application/workspace/commands/CloseGap.ts';
import { CorrectTermCommand } from '../../application/workspace/commands/CorrectTerm.ts';
import { RemoveContactCommand } from '../../application/workspace/commands/RemoveContact.ts';
import { RemoveNoteCommand } from '../../application/workspace/commands/RemoveNote.ts';
import { SaveContactCommand } from '../../application/workspace/commands/SaveContact.ts';
import { SaveNoteCommand } from '../../application/workspace/commands/SaveNote.ts';
import { SetMissionCommand } from '../../application/workspace/commands/SetMission.ts';
import { SetSourcePurposeCommand } from '../../application/workspace/commands/SetSourcePurpose.ts';
import { GetSubjectMissionQuery } from '../../application/workspace/queries/GetSubjectMission.ts';
import { GetSubjectWorkspaceQuery } from '../../application/workspace/queries/GetSubjectWorkspace.ts';
import { fields, id, type Register, sendFromWindow } from './channels.ts';

const done = async (work: Promise<unknown>) => {
  await work;
  return true;
};

export function registerWorkspaceChannels(register: Register, mediator: Mediator): void {
  register('workspace:get', (kidId, subjectId) =>
    mediator.send(GetSubjectWorkspaceQuery, { kidId: id(kidId), subjectId }),
  );
  register('workspace:mission', (kidId, subjectId) =>
    mediator.send(GetSubjectMissionQuery, { kidId: id(kidId), subjectId }),
  );
  register('workspace:setMission', (kidId, subjectId, mission) =>
    sendFromWindow(mediator, SetMissionCommand, { ...fields(mission), kidId, subjectId }),
  );
  register('workspace:correctTerm', (kidId, termId, change) =>
    sendFromWindow(mediator, CorrectTermCommand, { ...fields(change), kidId, termId }),
  );
  register('workspace:setPurpose', (kidId, materialId, purpose) =>
    sendFromWindow(mediator, SetSourcePurposeCommand, { kidId, materialId, purpose }),
  );
  register('workspace:closeGap', (kidId, gapId) => sendFromWindow(mediator, CloseGapCommand, { kidId, gapId }));
  register('workspace:saveContact', (kidId, contact) =>
    sendFromWindow(mediator, SaveContactCommand, { ...fields(contact), kidId }),
  );
  register('workspace:removeContact', (kidId, contactId) =>
    done(sendFromWindow(mediator, RemoveContactCommand, { kidId, contactId })),
  );
  register('workspace:saveNote', (kidId, note) =>
    sendFromWindow(mediator, SaveNoteCommand, { ...fields(note), kidId }),
  );
  register('workspace:removeNote', (kidId, noteId) =>
    done(sendFromWindow(mediator, RemoveNoteCommand, { kidId, noteId })),
  );
  register('workspace:correctRecord', (kidId, number, change) =>
    sendFromWindow(mediator, CorrectLearningRecordCommand, { ...fields(change), kidId, number }),
  );
}
