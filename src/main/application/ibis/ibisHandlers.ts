import { register, type Registration } from '../behaviors/createMediator.ts';
import { ActInPracticeCommand, ActInPracticeCommandHandler } from './commands/ActInPractice.ts';
import { AnswerIbisFormCommand, AnswerIbisFormCommandHandler } from './commands/AnswerIbisForm.ts';
import { AskDaysCommand, AskDaysCommandHandler } from './commands/AskDays.ts';
import { AskTopicsCommand, AskTopicsCommandHandler } from './commands/AskTopics.ts';
import { ChooseSubjectCommand, ChooseSubjectCommandHandler } from './commands/ChooseSubject.ts';
import { CreateIbisWorksheetCommand, CreateIbisWorksheetCommandHandler } from './commands/CreateIbisWorksheet.ts';
import { FinishSessionCommand, FinishSessionCommandHandler } from './commands/FinishSession.ts';
import { HandOverIbisEventsCommand, HandOverIbisEventsCommandHandler } from './commands/HandOverIbisEvents.ts';
import { KidSaysCommand, KidSaysCommandHandler } from './commands/KidSays.ts';
import { OpenIbisCommand, OpenIbisCommandHandler } from './commands/OpenIbis.ts';
import { OpenPageCommand, OpenPageCommandHandler } from './commands/OpenPage.ts';
import { PracticeSayCommand, PracticeSayCommandHandler } from './commands/PracticeSay.ts';
import { ProposeMissionCommand, ProposeMissionCommandHandler } from './commands/ProposeMission.ts';
import { SetIbisPageCommand, SetIbisPageCommandHandler } from './commands/SetIbisPage.ts';
import { ShowSolutionCommand, ShowSolutionCommandHandler } from './commands/ShowSolution.ts';
import { ShowTaskCommand, ShowTaskCommandHandler } from './commands/ShowTask.ts';
import { ShowVariantCommand, ShowVariantCommandHandler } from './commands/ShowVariant.ts';
import { StartIbisPracticeCommand, StartIbisPracticeCommandHandler } from './commands/StartIbisPractice.ts';
import { StartPracticeFromTalkCommand, StartPracticeFromTalkCommandHandler } from './commands/StartPracticeFromTalk.ts';
import { TalkSayCommand, TalkSayCommandHandler } from './commands/TalkSay.ts';
import { WriteNoteCommand, WriteNoteCommandHandler } from './commands/WriteNote.ts';
import type { IbisDeps } from './IbisDeps.ts';
import { GetIbisViewQuery, GetIbisViewQueryHandler } from './queries/GetIbisView.ts';
import { GetLearnerQuery, GetLearnerQueryHandler } from './queries/GetLearner.ts';
import { GetTalkOverviewQuery, GetTalkOverviewQueryHandler } from './queries/GetTalkOverview.ts';
import { ListDueWordsQuery, ListDueWordsQueryHandler } from './queries/ListDueWords.ts';
import { ListIbisWorksheetsQuery, ListIbisWorksheetsQueryHandler } from './queries/ListIbisWorksheets.ts';
import { ListPracticeTasksQuery, ListPracticeTasksQueryHandler } from './queries/ListPracticeTasks.ts';
import { ListPracticeWordsQuery, ListPracticeWordsQueryHandler } from './queries/ListPracticeWords.ts';
import { ListTasksQuery, ListTasksQueryHandler } from './queries/ListTasks.ts';

export function ibisHandlers(deps: IbisDeps): Registration[] {
  return [
    register(ActInPracticeCommand, new ActInPracticeCommandHandler(deps)),
    register(AnswerIbisFormCommand, new AnswerIbisFormCommandHandler(deps)),
    register(AskDaysCommand, new AskDaysCommandHandler(deps)),
    register(AskTopicsCommand, new AskTopicsCommandHandler(deps)),
    register(ProposeMissionCommand, new ProposeMissionCommandHandler(deps)),
    register(ChooseSubjectCommand, new ChooseSubjectCommandHandler(deps)),
    register(CreateIbisWorksheetCommand, new CreateIbisWorksheetCommandHandler(deps)),
    register(FinishSessionCommand, new FinishSessionCommandHandler(deps)),
    register(KidSaysCommand, new KidSaysCommandHandler(deps)),
    register(OpenIbisCommand, new OpenIbisCommandHandler(deps)),
    register(OpenPageCommand, new OpenPageCommandHandler(deps)),
    register(PracticeSayCommand, new PracticeSayCommandHandler(deps)),
    register(SetIbisPageCommand, new SetIbisPageCommandHandler(deps)),
    register(HandOverIbisEventsCommand, new HandOverIbisEventsCommandHandler(deps)),
    register(ShowSolutionCommand, new ShowSolutionCommandHandler(deps)),
    register(ShowTaskCommand, new ShowTaskCommandHandler(deps)),
    register(ShowVariantCommand, new ShowVariantCommandHandler(deps)),
    register(StartIbisPracticeCommand, new StartIbisPracticeCommandHandler(deps)),
    register(StartPracticeFromTalkCommand, new StartPracticeFromTalkCommandHandler(deps)),
    register(TalkSayCommand, new TalkSayCommandHandler(deps)),
    register(WriteNoteCommand, new WriteNoteCommandHandler(deps)),
    register(GetIbisViewQuery, new GetIbisViewQueryHandler(deps)),
    register(GetLearnerQuery, new GetLearnerQueryHandler(deps)),
    register(GetTalkOverviewQuery, new GetTalkOverviewQueryHandler(deps)),
    register(ListDueWordsQuery, new ListDueWordsQueryHandler(deps)),
    register(ListIbisWorksheetsQuery, new ListIbisWorksheetsQueryHandler(deps)),
    register(ListPracticeTasksQuery, new ListPracticeTasksQueryHandler(deps)),
    register(ListPracticeWordsQuery, new ListPracticeWordsQueryHandler(deps)),
    register(ListTasksQuery, new ListTasksQueryHandler(deps)),
  ];
}
