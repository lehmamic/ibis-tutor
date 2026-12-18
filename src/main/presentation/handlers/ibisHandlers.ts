import { register, type Registration } from '../../application/behaviors/createMediator.ts';
import { ActInPracticeCommand, ActInPracticeCommandHandler } from '../../application/ibis/commands/ActInPractice.ts';
import { AnswerIbisFormCommand, AnswerIbisFormCommandHandler } from '../../application/ibis/commands/AnswerIbisForm.ts';
import { AskDaysCommand, AskDaysCommandHandler } from '../../application/ibis/commands/AskDays.ts';
import { AskSelfRatingCommand, AskSelfRatingCommandHandler } from '../../application/ibis/commands/AskSelfRating.ts';
import { ChooseSubjectCommand, ChooseSubjectCommandHandler } from '../../application/ibis/commands/ChooseSubject.ts';
import {
  CreateIbisWorksheetCommand,
  CreateIbisWorksheetCommandHandler,
} from '../../application/ibis/commands/CreateIbisWorksheet.ts';
import { FinishSessionCommand, FinishSessionCommandHandler } from '../../application/ibis/commands/FinishSession.ts';
import {
  GetPracticeRoundCommand,
  GetPracticeRoundCommandHandler,
} from '../../application/ibis/commands/GetPracticeRound.ts';
import {
  HandOverIbisEventsCommand,
  HandOverIbisEventsCommandHandler,
} from '../../application/ibis/commands/HandOverIbisEvents.ts';
import { KidSaysCommand, KidSaysCommandHandler } from '../../application/ibis/commands/KidSays.ts';
import {
  ListPracticeTasksCommand,
  ListPracticeTasksCommandHandler,
} from '../../application/ibis/commands/ListPracticeTasks.ts';
import { OpenIbisCommand, OpenIbisCommandHandler } from '../../application/ibis/commands/OpenIbis.ts';
import { OpenPageCommand, OpenPageCommandHandler } from '../../application/ibis/commands/OpenPage.ts';
import { PracticeSayCommand, PracticeSayCommandHandler } from '../../application/ibis/commands/PracticeSay.ts';
import { ProposeMethodCommand, ProposeMethodCommandHandler } from '../../application/ibis/commands/ProposeMethod.ts';
import { ProposeMissionCommand, ProposeMissionCommandHandler } from '../../application/ibis/commands/ProposeMission.ts';
import {
  RecordDiagnosisCommand,
  RecordDiagnosisCommandHandler,
} from '../../application/ibis/commands/RecordDiagnosis.ts';
import { SetIbisPageCommand, SetIbisPageCommandHandler } from '../../application/ibis/commands/SetIbisPage.ts';
import { ShowModelCommand, ShowModelCommandHandler } from '../../application/ibis/commands/ShowModel.ts';
import { ShowSolutionCommand, ShowSolutionCommandHandler } from '../../application/ibis/commands/ShowSolution.ts';
import { ShowTaskCommand, ShowTaskCommandHandler } from '../../application/ibis/commands/ShowTask.ts';
import { ShowVariantCommand, ShowVariantCommandHandler } from '../../application/ibis/commands/ShowVariant.ts';
import { SpeakCommand, SpeakCommandHandler } from '../../application/ibis/commands/Speak.ts';
import {
  StartIbisPracticeCommand,
  StartIbisPracticeCommandHandler,
} from '../../application/ibis/commands/StartIbisPractice.ts';
import {
  StartPracticeFromTalkCommand,
  StartPracticeFromTalkCommandHandler,
} from '../../application/ibis/commands/StartPracticeFromTalk.ts';
import { TalkSayCommand, TalkSayCommandHandler } from '../../application/ibis/commands/TalkSay.ts';
import { WriteNoteCommand, WriteNoteCommandHandler } from '../../application/ibis/commands/WriteNote.ts';
import type { IbisDeps } from '../../application/ibis/IbisDeps.ts';
import { GetIbisViewQuery, GetIbisViewQueryHandler } from '../../application/ibis/queries/GetIbisView.ts';
import { GetLearnerQuery, GetLearnerQueryHandler } from '../../application/ibis/queries/GetLearner.ts';
import { GetNextRoundQuery, GetNextRoundQueryHandler } from '../../application/ibis/queries/GetNextRound.ts';
import { GetTalkOverviewQuery, GetTalkOverviewQueryHandler } from '../../application/ibis/queries/GetTalkOverview.ts';
import { GetTopicStateQuery, GetTopicStateQueryHandler } from '../../application/ibis/queries/GetTopicState.ts';
import {
  ListIbisWorksheetsQuery,
  ListIbisWorksheetsQueryHandler,
} from '../../application/ibis/queries/ListIbisWorksheets.ts';
import { ListTasksQuery, ListTasksQueryHandler } from '../../application/ibis/queries/ListTasks.ts';

export function ibisHandlers(deps: IbisDeps): Registration[] {
  return [
    register(ActInPracticeCommand, new ActInPracticeCommandHandler(deps)),
    register(AnswerIbisFormCommand, new AnswerIbisFormCommandHandler(deps)),
    register(AskDaysCommand, new AskDaysCommandHandler(deps)),
    register(AskSelfRatingCommand, new AskSelfRatingCommandHandler(deps)),
    register(ProposeMethodCommand, new ProposeMethodCommandHandler(deps)),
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
    register(RecordDiagnosisCommand, new RecordDiagnosisCommandHandler(deps)),
    register(ShowModelCommand, new ShowModelCommandHandler(deps)),
    register(SpeakCommand, new SpeakCommandHandler(deps)),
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
    register(GetNextRoundQuery, new GetNextRoundQueryHandler(deps)),
    register(GetTopicStateQuery, new GetTopicStateQueryHandler(deps)),
    register(ListIbisWorksheetsQuery, new ListIbisWorksheetsQueryHandler(deps)),
    register(ListPracticeTasksCommand, new ListPracticeTasksCommandHandler(deps)),
    register(GetPracticeRoundCommand, new GetPracticeRoundCommandHandler(deps)),
    register(ListTasksQuery, new ListTasksQueryHandler(deps)),
  ];
}
