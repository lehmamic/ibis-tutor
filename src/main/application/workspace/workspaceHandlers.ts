import { register, type Registration } from '../behaviors/createMediator.ts';
import { AddLearningRecordCommand, AddLearningRecordCommandHandler } from '../records/commands/AddLearningRecord.ts';
import {
  CorrectLearningRecordCommand,
  CorrectLearningRecordCommandHandler,
} from '../records/commands/CorrectLearningRecord.ts';
import { ListLearningRecordsQuery, ListLearningRecordsQueryHandler } from '../records/queries/ListLearningRecords.ts';
import { AddNoteCommand, AddNoteCommandHandler } from './commands/AddNote.ts';
import { AddTermCommand, AddTermCommandHandler } from './commands/AddTerm.ts';
import { AnnotateSourceCommand, AnnotateSourceCommandHandler } from './commands/AnnotateSource.ts';
import { CloseGapCommand, CloseGapCommandHandler } from './commands/CloseGap.ts';
import { CorrectTermCommand, CorrectTermCommandHandler } from './commands/CorrectTerm.ts';
import { NoteGapCommand, NoteGapCommandHandler } from './commands/NoteGap.ts';
import { RemoveContactCommand, RemoveContactCommandHandler } from './commands/RemoveContact.ts';
import { RemoveNoteCommand, RemoveNoteCommandHandler } from './commands/RemoveNote.ts';
import { SaveContactCommand, SaveContactCommandHandler } from './commands/SaveContact.ts';
import { SaveNoteCommand, SaveNoteCommandHandler } from './commands/SaveNote.ts';
import { SetMissionCommand, SetMissionCommandHandler } from './commands/SetMission.ts';
import { SetSourcePurposeCommand, SetSourcePurposeCommandHandler } from './commands/SetSourcePurpose.ts';
import { UpdateNoteCommand, UpdateNoteCommandHandler } from './commands/UpdateNote.ts';
import { UpdateTermCommand, UpdateTermCommandHandler } from './commands/UpdateTerm.ts';
import { GetSubjectMissionQuery, GetSubjectMissionQueryHandler } from './queries/GetSubjectMission.ts';
import { GetSubjectWorkspaceQuery, GetSubjectWorkspaceQueryHandler } from './queries/GetSubjectWorkspace.ts';
import { GetWorkspaceQuery, GetWorkspaceQueryHandler } from './queries/GetWorkspace.ts';
import { ListGlossaryQuery, ListGlossaryQueryHandler } from './queries/ListGlossary.ts';
import { ListSourcesQuery, ListSourcesQueryHandler } from './queries/ListSources.ts';
import type { WorkspaceDeps } from './WorkspaceDeps.ts';

export function workspaceHandlers(deps: WorkspaceDeps): Registration[] {
  return [
    register(AddTermCommand, new AddTermCommandHandler(deps)),
    register(UpdateTermCommand, new UpdateTermCommandHandler(deps)),
    register(CorrectTermCommand, new CorrectTermCommandHandler(deps)),
    register(AnnotateSourceCommand, new AnnotateSourceCommandHandler(deps)),
    register(SetSourcePurposeCommand, new SetSourcePurposeCommandHandler(deps)),
    register(NoteGapCommand, new NoteGapCommandHandler(deps)),
    register(CloseGapCommand, new CloseGapCommandHandler(deps)),
    register(SaveContactCommand, new SaveContactCommandHandler(deps)),
    register(RemoveContactCommand, new RemoveContactCommandHandler(deps)),
    register(AddNoteCommand, new AddNoteCommandHandler(deps)),
    register(UpdateNoteCommand, new UpdateNoteCommandHandler(deps)),
    register(SaveNoteCommand, new SaveNoteCommandHandler(deps)),
    register(RemoveNoteCommand, new RemoveNoteCommandHandler(deps)),
    register(SetMissionCommand, new SetMissionCommandHandler(deps)),
    register(GetWorkspaceQuery, new GetWorkspaceQueryHandler(deps)),
    register(GetSubjectMissionQuery, new GetSubjectMissionQueryHandler(deps)),
    register(GetSubjectWorkspaceQuery, new GetSubjectWorkspaceQueryHandler(deps)),
    register(ListGlossaryQuery, new ListGlossaryQueryHandler(deps)),
    register(ListSourcesQuery, new ListSourcesQueryHandler(deps)),
    register(AddLearningRecordCommand, new AddLearningRecordCommandHandler(deps)),
    register(CorrectLearningRecordCommand, new CorrectLearningRecordCommandHandler(deps)),
    register(ListLearningRecordsQuery, new ListLearningRecordsQueryHandler(deps)),
  ];
}
