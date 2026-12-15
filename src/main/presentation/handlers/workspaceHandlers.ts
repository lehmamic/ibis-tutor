import { register, type Registration } from '../../application/behaviors/createMediator.ts';
import type { ReadinessDeps } from '../../application/goals/readiness.ts';
import {
  AddLearningRecordCommand,
  AddLearningRecordCommandHandler,
} from '../../application/records/commands/AddLearningRecord.ts';
import {
  CorrectLearningRecordCommand,
  CorrectLearningRecordCommandHandler,
} from '../../application/records/commands/CorrectLearningRecord.ts';
import {
  ListLearningRecordsQuery,
  ListLearningRecordsQueryHandler,
} from '../../application/records/queries/ListLearningRecords.ts';
import { AddNoteCommand, AddNoteCommandHandler } from '../../application/workspace/commands/AddNote.ts';
import { AddTermCommand, AddTermCommandHandler } from '../../application/workspace/commands/AddTerm.ts';
import {
  AnnotateSourceCommand,
  AnnotateSourceCommandHandler,
} from '../../application/workspace/commands/AnnotateSource.ts';
import { CloseGapCommand, CloseGapCommandHandler } from '../../application/workspace/commands/CloseGap.ts';
import { CorrectTermCommand, CorrectTermCommandHandler } from '../../application/workspace/commands/CorrectTerm.ts';
import { NoteGapCommand, NoteGapCommandHandler } from '../../application/workspace/commands/NoteGap.ts';
import {
  RemoveContactCommand,
  RemoveContactCommandHandler,
} from '../../application/workspace/commands/RemoveContact.ts';
import { RemoveNoteCommand, RemoveNoteCommandHandler } from '../../application/workspace/commands/RemoveNote.ts';
import { SaveContactCommand, SaveContactCommandHandler } from '../../application/workspace/commands/SaveContact.ts';
import { SaveNoteCommand, SaveNoteCommandHandler } from '../../application/workspace/commands/SaveNote.ts';
import { SetMissionCommand, SetMissionCommandHandler } from '../../application/workspace/commands/SetMission.ts';
import {
  SetSourcePurposeCommand,
  SetSourcePurposeCommandHandler,
} from '../../application/workspace/commands/SetSourcePurpose.ts';
import { UpdateNoteCommand, UpdateNoteCommandHandler } from '../../application/workspace/commands/UpdateNote.ts';
import { UpdateTermCommand, UpdateTermCommandHandler } from '../../application/workspace/commands/UpdateTerm.ts';
import {
  GetSubjectMissionQuery,
  GetSubjectMissionQueryHandler,
} from '../../application/workspace/queries/GetSubjectMission.ts';
import {
  GetSubjectWorkspaceQuery,
  GetSubjectWorkspaceQueryHandler,
} from '../../application/workspace/queries/GetSubjectWorkspace.ts';
import { GetWorkspaceQuery, GetWorkspaceQueryHandler } from '../../application/workspace/queries/GetWorkspace.ts';
import { ListGlossaryQuery, ListGlossaryQueryHandler } from '../../application/workspace/queries/ListGlossary.ts';
import { ListSourcesQuery, ListSourcesQueryHandler } from '../../application/workspace/queries/ListSources.ts';
import type { WorkspaceDeps } from '../../application/workspace/WorkspaceDeps.ts';

export function workspaceHandlers(deps: WorkspaceDeps, plans: ReadinessDeps): Registration[] {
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
    register(GetWorkspaceQuery, new GetWorkspaceQueryHandler(deps, plans)),
    register(GetSubjectMissionQuery, new GetSubjectMissionQueryHandler(deps)),
    register(GetSubjectWorkspaceQuery, new GetSubjectWorkspaceQueryHandler(deps)),
    register(ListGlossaryQuery, new ListGlossaryQueryHandler(deps)),
    register(ListSourcesQuery, new ListSourcesQueryHandler(deps)),
    register(AddLearningRecordCommand, new AddLearningRecordCommandHandler(deps)),
    register(CorrectLearningRecordCommand, new CorrectLearningRecordCommandHandler(deps)),
    register(ListLearningRecordsQuery, new ListLearningRecordsQueryHandler(deps)),
  ];
}
