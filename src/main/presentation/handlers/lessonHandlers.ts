import type { IDomainEventHandler } from '../../application/abstractions/IDomainEventHandler.ts';
import { register, type Registration } from '../../application/behaviors/createMediator.ts';
import {
  AnswerLessonQuestionCommand,
  AnswerLessonQuestionCommandHandler,
} from '../../application/lessons/commands/AnswerLessonQuestion.ts';
import { FinishLessonCommand, FinishLessonCommandHandler } from '../../application/lessons/commands/FinishLesson.ts';
import { NoticeLessonCommand, NoticeLessonCommandHandler } from '../../application/lessons/commands/NoticeLesson.ts';
import {
  RecordLessonDraftCommand,
  RecordLessonDraftCommandHandler,
} from '../../application/lessons/commands/RecordLessonDraft.ts';
import { RequestLessonCommand, RequestLessonCommandHandler } from '../../application/lessons/commands/RequestLesson.ts';
import { ShowLessonCommand, ShowLessonCommandHandler } from '../../application/lessons/commands/ShowLesson.ts';
import {
  WithdrawLessonCommand,
  WithdrawLessonCommandHandler,
} from '../../application/lessons/commands/WithdrawLesson.ts';
import { WriteLessonForNewBlock } from '../../application/lessons/eventHandlers/WriteLessonForNewBlock.ts';
import { WriteLessonForNewMaterial } from '../../application/lessons/eventHandlers/WriteLessonForNewMaterial.ts';
import type { LessonDeps } from '../../application/lessons/LessonDeps.ts';
import { GetLessonQuery, GetLessonQueryHandler } from '../../application/lessons/queries/GetLesson.ts';
import {
  GetLessonPromptQuery,
  GetLessonPromptQueryHandler,
} from '../../application/lessons/queries/GetLessonPrompt.ts';
import { ListLessonsQuery, ListLessonsQueryHandler } from '../../application/lessons/queries/ListLessons.ts';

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
  ];
}

export function lessonEventHandlers(deps: LessonDeps): IDomainEventHandler[] {
  return [
    new WriteLessonForNewMaterial(deps),
    new WriteLessonForNewBlock(deps, 'PracticeFinished'),
    new WriteLessonForNewBlock(deps, 'WorksheetDiagnosed'),
  ] as IDomainEventHandler[];
}
