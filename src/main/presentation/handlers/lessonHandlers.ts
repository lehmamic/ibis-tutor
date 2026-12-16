import type { IDomainEventHandler } from '../../application/abstractions/IDomainEventHandler.ts';
import { register, type Registration } from '../../application/behaviors/createMediator.ts';
import {
  AnswerLessonQuestionCommand,
  AnswerLessonQuestionCommandHandler,
} from '../../application/lessons/commands/AnswerLessonQuestion.ts';
import { FinishLessonCommand, FinishLessonCommandHandler } from '../../application/lessons/commands/FinishLesson.ts';
import { NoticeLessonCommand, NoticeLessonCommandHandler } from '../../application/lessons/commands/NoticeLesson.ts';
import { PrintGlossaryCommand, PrintGlossaryCommandHandler } from '../../application/lessons/commands/PrintGlossary.ts';
import {
  PrintReferenceCommand,
  PrintReferenceCommandHandler,
} from '../../application/lessons/commands/PrintReference.ts';
import {
  RecordLessonDraftCommand,
  RecordLessonDraftCommandHandler,
} from '../../application/lessons/commands/RecordLessonDraft.ts';
import {
  RecordReferenceDraftCommand,
  RecordReferenceDraftCommandHandler,
} from '../../application/lessons/commands/RecordReferenceDraft.ts';
import { RequestLessonCommand, RequestLessonCommandHandler } from '../../application/lessons/commands/RequestLesson.ts';
import {
  RequestReferenceCommand,
  RequestReferenceCommandHandler,
} from '../../application/lessons/commands/RequestReference.ts';
import { ShowLessonCommand, ShowLessonCommandHandler } from '../../application/lessons/commands/ShowLesson.ts';
import {
  WithdrawLessonCommand,
  WithdrawLessonCommandHandler,
} from '../../application/lessons/commands/WithdrawLesson.ts';
import {
  WithdrawReferenceCommand,
  WithdrawReferenceCommandHandler,
} from '../../application/lessons/commands/WithdrawReference.ts';
import { ExtendReferenceAfterUpdate } from '../../application/lessons/eventHandlers/ExtendReferenceAfterUpdate.ts';
import { ExtendReferenceForNewLesson } from '../../application/lessons/eventHandlers/ExtendReferenceForNewLesson.ts';
import { StopReferenceJobsOnWithdrawal } from '../../application/lessons/eventHandlers/StopReferenceJobsOnWithdrawal.ts';
import { WithdrawReferenceOfLesson } from '../../application/lessons/eventHandlers/WithdrawReferenceOfLesson.ts';
import { WriteLessonForNewBlock } from '../../application/lessons/eventHandlers/WriteLessonForNewBlock.ts';
import { WriteLessonForNewMaterial } from '../../application/lessons/eventHandlers/WriteLessonForNewMaterial.ts';
import type { LessonDeps } from '../../application/lessons/LessonDeps.ts';
import {
  GetGlossaryPageQuery,
  GetGlossaryPageQueryHandler,
} from '../../application/lessons/queries/GetGlossaryPage.ts';
import { GetLessonQuery, GetLessonQueryHandler } from '../../application/lessons/queries/GetLesson.ts';
import {
  GetLessonPromptQuery,
  GetLessonPromptQueryHandler,
} from '../../application/lessons/queries/GetLessonPrompt.ts';
import { GetReferenceQuery, GetReferenceQueryHandler } from '../../application/lessons/queries/GetReference.ts';
import {
  GetReferencePromptQuery,
  GetReferencePromptQueryHandler,
} from '../../application/lessons/queries/GetReferencePrompt.ts';
import { ListLessonsQuery, ListLessonsQueryHandler } from '../../application/lessons/queries/ListLessons.ts';
import { ListReferencesQuery, ListReferencesQueryHandler } from '../../application/lessons/queries/ListReferences.ts';

export function lessonHandlers(deps: LessonDeps): Registration[] {
  return [
    register(RequestLessonCommand, new RequestLessonCommandHandler(deps)),
    register(ShowLessonCommand, new ShowLessonCommandHandler(deps)),
    register(AnswerLessonQuestionCommand, new AnswerLessonQuestionCommandHandler(deps)),
    register(FinishLessonCommand, new FinishLessonCommandHandler(deps)),
    register(WithdrawLessonCommand, new WithdrawLessonCommandHandler(deps)),
    register(NoticeLessonCommand, new NoticeLessonCommandHandler(deps)),
    register(RecordLessonDraftCommand, new RecordLessonDraftCommandHandler(deps)),
    register(ListLessonsQuery, new ListLessonsQueryHandler(deps)),
    register(GetLessonQuery, new GetLessonQueryHandler(deps)),
    register(GetLessonPromptQuery, new GetLessonPromptQueryHandler(deps)),
    register(RequestReferenceCommand, new RequestReferenceCommandHandler(deps)),
    register(RecordReferenceDraftCommand, new RecordReferenceDraftCommandHandler(deps)),
    register(WithdrawReferenceCommand, new WithdrawReferenceCommandHandler(deps)),
    register(PrintReferenceCommand, new PrintReferenceCommandHandler(deps)),
    register(PrintGlossaryCommand, new PrintGlossaryCommandHandler(deps)),
    register(GetReferenceQuery, new GetReferenceQueryHandler(deps)),
    register(ListReferencesQuery, new ListReferencesQueryHandler(deps)),
    register(GetReferencePromptQuery, new GetReferencePromptQueryHandler(deps)),
    register(GetGlossaryPageQuery, new GetGlossaryPageQueryHandler(deps)),
  ];
}

export function lessonEventHandlers(deps: LessonDeps): IDomainEventHandler[] {
  return [
    new WriteLessonForNewMaterial(deps),
    new WriteLessonForNewBlock(deps, 'PracticeFinished'),
    new WriteLessonForNewBlock(deps, 'WorksheetDiagnosed'),
    new ExtendReferenceForNewLesson(deps),
    new ExtendReferenceAfterUpdate(deps),
    new StopReferenceJobsOnWithdrawal(deps),
    new WithdrawReferenceOfLesson(deps),
  ] as IDomainEventHandler[];
}
