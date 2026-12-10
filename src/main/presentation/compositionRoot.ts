// compositionRoot.ts – Wires the layers together: the one place that knows them all. mediatorFor(actor) is how an
// entry point sends a request: the actor goes with it through the behaviors and the handler. The mediator is built
// on first use, so importing this file runs nothing. What only Electron can do (the window, the dialogs, updating,
// installing Claude Code) comes in with plugIn() from index.ts; until then it does nothing (tests).
// startApp() brings the data folder up to date and starts what runs in the background, in the order the app needs.
import fs from 'node:fs/promises';
import path from 'node:path';

import type { IAppLifecycle } from '../application/abstractions/IAppLifecycle.ts';
import type { IClaudeSetup } from '../application/abstractions/IClaudeSetup.ts';
import type { Actor } from '../application/abstractions/ICurrentActor.ts';
import type { IFileOpener, IPdfPrinter } from '../application/abstractions/IFiles.ts';
import type { IUpdates } from '../application/abstractions/IUpdater.ts';
import type { IWindow } from '../application/abstractions/IWindow.ts';
import type { Mediator } from '../application/abstractions/Mediator.ts';
import { createMediator, register } from '../application/behaviors/createMediator.ts';
import { FOLDER_MOVING } from '../application/behaviors/DataFolderBehavior.ts';
import { standardBehaviors } from '../application/behaviors/index.ts';
import { AddAppointmentCommand, AddAppointmentCommandHandler } from '../application/goals/commands/AddAppointment.ts';
import { AddGoalCommand, AddGoalCommandHandler } from '../application/goals/commands/AddGoal.ts';
import {
  DeleteAppointmentCommand,
  DeleteAppointmentCommandHandler,
} from '../application/goals/commands/DeleteAppointment.ts';
import { PlanGoalCommand, PlanGoalCommandHandler } from '../application/goals/commands/PlanGoal.ts';
import { RemoveGoalCommand, RemoveGoalCommandHandler } from '../application/goals/commands/RemoveGoal.ts';
import { SetDayTimesCommand, SetDayTimesCommandHandler } from '../application/goals/commands/SetDayTimes.ts';
import { SetTopicLevelsCommand, SetTopicLevelsCommandHandler } from '../application/goals/commands/SetTopicLevels.ts';
import {
  SyncAppointmentsCommand,
  SyncAppointmentsCommandHandler,
} from '../application/goals/commands/SyncAppointments.ts';
import { UpdateGoalCommand, UpdateGoalCommandHandler } from '../application/goals/commands/UpdateGoal.ts';
import { UpdatePlanStepCommand, UpdatePlanStepCommandHandler } from '../application/goals/commands/UpdatePlanStep.ts';
import type { GoalDeps } from '../application/goals/GoalDeps.ts';
import { GetPlanQuery, GetPlanQueryHandler } from '../application/goals/queries/GetPlan.ts';
import { GetTodayQuery, GetTodayQueryHandler } from '../application/goals/queries/GetToday.ts';
import { ActInPracticeCommand, ActInPracticeCommandHandler } from '../application/ibis/commands/ActInPractice.ts';
import { AnswerIbisFormCommand, AnswerIbisFormCommandHandler } from '../application/ibis/commands/AnswerIbisForm.ts';
import { AskDaysCommand, AskDaysCommandHandler } from '../application/ibis/commands/AskDays.ts';
import { AskTopicsCommand, AskTopicsCommandHandler } from '../application/ibis/commands/AskTopics.ts';
import { ChooseSubjectCommand, ChooseSubjectCommandHandler } from '../application/ibis/commands/ChooseSubject.ts';
import {
  CreateIbisWorksheetCommand,
  CreateIbisWorksheetCommandHandler,
} from '../application/ibis/commands/CreateIbisWorksheet.ts';
import { FinishSessionCommand, FinishSessionCommandHandler } from '../application/ibis/commands/FinishSession.ts';
import { KidSaysCommand, KidSaysCommandHandler } from '../application/ibis/commands/KidSays.ts';
import { OpenIbisCommand, OpenIbisCommandHandler } from '../application/ibis/commands/OpenIbis.ts';
import { OpenPageCommand, OpenPageCommandHandler } from '../application/ibis/commands/OpenPage.ts';
import { PracticeSayCommand, PracticeSayCommandHandler } from '../application/ibis/commands/PracticeSay.ts';
import { SetIbisPageCommand, SetIbisPageCommandHandler } from '../application/ibis/commands/SetIbisPage.ts';
import { ShowSolutionCommand, ShowSolutionCommandHandler } from '../application/ibis/commands/ShowSolution.ts';
import { ShowTaskCommand, ShowTaskCommandHandler } from '../application/ibis/commands/ShowTask.ts';
import { ShowVariantCommand, ShowVariantCommandHandler } from '../application/ibis/commands/ShowVariant.ts';
import {
  StartIbisPracticeCommand,
  StartIbisPracticeCommandHandler,
} from '../application/ibis/commands/StartIbisPractice.ts';
import {
  StartPracticeFromTalkCommand,
  StartPracticeFromTalkCommandHandler,
} from '../application/ibis/commands/StartPracticeFromTalk.ts';
import { TalkSayCommand, TalkSayCommandHandler } from '../application/ibis/commands/TalkSay.ts';
import { WriteNoteCommand, WriteNoteCommandHandler } from '../application/ibis/commands/WriteNote.ts';
import type { IbisDeps } from '../application/ibis/IbisDeps.ts';
import { GetIbisViewQuery, GetIbisViewQueryHandler } from '../application/ibis/queries/GetIbisView.ts';
import { GetLearnerQuery, GetLearnerQueryHandler } from '../application/ibis/queries/GetLearner.ts';
import { GetTalkOverviewQuery, GetTalkOverviewQueryHandler } from '../application/ibis/queries/GetTalkOverview.ts';
import { ListDueWordsQuery, ListDueWordsQueryHandler } from '../application/ibis/queries/ListDueWords.ts';
import {
  ListIbisWorksheetsQuery,
  ListIbisWorksheetsQueryHandler,
} from '../application/ibis/queries/ListIbisWorksheets.ts';
import {
  ListPracticeTasksQuery,
  ListPracticeTasksQueryHandler,
} from '../application/ibis/queries/ListPracticeTasks.ts';
import {
  ListPracticeWordsQuery,
  ListPracticeWordsQueryHandler,
} from '../application/ibis/queries/ListPracticeWords.ts';
import { ListTasksQuery, ListTasksQueryHandler } from '../application/ibis/queries/ListTasks.ts';
import { ApproveJobCommand, ApproveJobCommandHandler } from '../application/jobs/commands/ApproveJob.ts';
import { DecideJobCommand, DecideJobCommandHandler } from '../application/jobs/commands/DecideJob.ts';
import { StartQueuedJob } from '../application/jobs/eventHandlers/StartQueuedJob.ts';
import type { JobDeps } from '../application/jobs/JobDeps.ts';
import { AddKidCommand, AddKidCommandHandler } from '../application/kids/commands/AddKid.ts';
import { DrawAvatarCommand, DrawAvatarCommandHandler } from '../application/kids/commands/DrawAvatar.ts';
import { RemoveKidCommand, RemoveKidCommandHandler } from '../application/kids/commands/RemoveKid.ts';
import { UpdateProfileCommand, UpdateProfileCommandHandler } from '../application/kids/commands/UpdateProfile.ts';
import type { KidDeps } from '../application/kids/KidDeps.ts';
import { ListKidsQuery, ListKidsQueryHandler } from '../application/kids/queries/ListKids.ts';
import { ListSessionsQuery, ListSessionsQueryHandler } from '../application/kids/queries/ListSessions.ts';
import { ReadKidFileQuery, ReadKidFileQueryHandler } from '../application/kids/queries/ReadKidFile.ts';
import {
  AddMaterialTextCommand,
  AddMaterialTextCommandHandler,
} from '../application/material/commands/AddMaterialText.ts';
import {
  CorrectMaterialCommand,
  CorrectMaterialCommandHandler,
} from '../application/material/commands/CorrectMaterial.ts';
import { MakeExercisesCommand, MakeExercisesCommandHandler } from '../application/material/commands/MakeExercises.ts';
import { RetryJobCommand, RetryJobCommandHandler } from '../application/material/commands/RetryJob.ts';
import {
  UploadMaterialCommand,
  UploadMaterialCommandHandler,
} from '../application/material/commands/UploadMaterial.ts';
import {
  WithdrawMaterialCommand,
  WithdrawMaterialCommandHandler,
} from '../application/material/commands/WithdrawMaterial.ts';
import type { MaterialDeps } from '../application/material/MaterialDeps.ts';
import {
  GetMaterialOverviewQuery,
  GetMaterialOverviewQueryHandler,
} from '../application/material/queries/GetMaterialOverview.ts';
import { ListInboxQuery, ListInboxQueryHandler } from '../application/material/queries/ListInbox.ts';
import { ListMaterialQuery, ListMaterialQueryHandler } from '../application/material/queries/ListMaterial.ts';
import { LogInCommand, LogInCommandHandler } from '../application/parents/commands/LogIn.ts';
import { LogOutCommand, LogOutCommandHandler } from '../application/parents/commands/LogOut.ts';
import { SetPasswordCommand, SetPasswordCommandHandler } from '../application/parents/commands/SetPassword.ts';
import { HasPasswordQuery, HasPasswordQueryHandler } from '../application/parents/queries/HasPassword.ts';
import { IsParentsOpenQuery, IsParentsOpenQueryHandler } from '../application/parents/queries/IsParentsOpen.ts';
import {
  FinishPracticeCommand,
  FinishPracticeCommandHandler,
} from '../application/practice/commands/FinishPractice.ts';
import { NextTaskCommand, NextTaskCommandHandler } from '../application/practice/commands/NextTask.ts';
import { StartPracticeCommand, StartPracticeCommandHandler } from '../application/practice/commands/StartPractice.ts';
import { SubmitAnswerCommand, SubmitAnswerCommandHandler } from '../application/practice/commands/SubmitAnswer.ts';
import type { PracticeDeps } from '../application/practice/PracticeDeps.ts';
import { MoveFolderCommand, MoveFolderCommandHandler } from '../application/settings/commands/MoveFolder.ts';
import { PickFolderCommand, PickFolderCommandHandler } from '../application/settings/commands/PickFolder.ts';
import { RetryFolderCommand, RetryFolderCommandHandler } from '../application/settings/commands/RetryFolder.ts';
import { SetModeCommand, SetModeCommandHandler } from '../application/settings/commands/SetMode.ts';
import { SetModelCommand, SetModelCommandHandler } from '../application/settings/commands/SetModel.ts';
import { SetThemeCommand, SetThemeCommandHandler } from '../application/settings/commands/SetTheme.ts';
import { SetWeekStartCommand, SetWeekStartCommandHandler } from '../application/settings/commands/SetWeekStart.ts';
import {
  UseDefaultFolderCommand,
  UseDefaultFolderCommandHandler,
} from '../application/settings/commands/UseDefaultFolder.ts';
import { GetSettingsQuery, GetSettingsQueryHandler } from '../application/settings/queries/GetSettings.ts';
import type { SettingsDeps } from '../application/settings/SettingsDeps.ts';
import { RunSetupStepCommand, RunSetupStepCommandHandler } from '../application/setup/commands/RunSetupStep.ts';
import { CheckSetupQuery, CheckSetupQueryHandler } from '../application/setup/queries/CheckSetup.ts';
import { GetSetupQuery, GetSetupQueryHandler } from '../application/setup/queries/GetSetup.ts';
import { AddSubjectCommand, AddSubjectCommandHandler } from '../application/subjects/commands/AddSubject.ts';
import type { SubjectDeps } from '../application/subjects/SubjectDeps.ts';
import { AddTopicCommand, AddTopicCommandHandler } from '../application/topics/commands/AddTopic.ts';
import { MergeTopicsCommand, MergeTopicsCommandHandler } from '../application/topics/commands/MergeTopics.ts';
import { MoveMaterialCommand, MoveMaterialCommandHandler } from '../application/topics/commands/MoveMaterial.ts';
import { RenameTopicCommand, RenameTopicCommandHandler } from '../application/topics/commands/RenameTopic.ts';
import { SetTopicStatusCommand, SetTopicStatusCommandHandler } from '../application/topics/commands/SetTopicStatus.ts';
import { ContentFollowsTopicMerge } from '../application/topics/eventHandlers/ContentFollowsTopicMerge.ts';
import { GoalsFollowTopicMerge } from '../application/topics/eventHandlers/GoalsFollowTopicMerge.ts';
import { GetPracticeScopeQuery, GetPracticeScopeQueryHandler } from '../application/topics/queries/GetPracticeScope.ts';
import { GetTopicStatsQuery, GetTopicStatsQueryHandler } from '../application/topics/queries/GetTopicStats.ts';
import type { TopicDeps } from '../application/topics/TopicDeps.ts';
import {
  CheckForUpdatesCommand,
  CheckForUpdatesCommandHandler,
} from '../application/updates/commands/CheckForUpdates.ts';
import { InstallUpdateCommand, InstallUpdateCommandHandler } from '../application/updates/commands/InstallUpdate.ts';
import { SetAutoUpdatesCommand, SetAutoUpdatesCommandHandler } from '../application/updates/commands/SetAutoUpdates.ts';
import {
  SetUpdateChannelCommand,
  SetUpdateChannelCommandHandler,
} from '../application/updates/commands/SetUpdateChannel.ts';
import { GetUpdatesQuery, GetUpdatesQueryHandler } from '../application/updates/queries/GetUpdates.ts';
import {
  ClarifyWorksheetItemCommand,
  ClarifyWorksheetItemCommandHandler,
} from '../application/worksheets/commands/ClarifyWorksheetItem.ts';
import {
  ComposeWorksheetCommand,
  ComposeWorksheetCommandHandler,
} from '../application/worksheets/commands/ComposeWorksheet.ts';
import {
  CreateWorksheetCommand,
  CreateWorksheetCommandHandler,
} from '../application/worksheets/commands/CreateWorksheet.ts';
import {
  FailWorksheetCheckCommand,
  FailWorksheetCheckCommandHandler,
} from '../application/worksheets/commands/FailWorksheetCheck.ts';
import { OpenWorksheetCommand, OpenWorksheetCommandHandler } from '../application/worksheets/commands/OpenWorksheet.ts';
import {
  RecordWorksheetCheckCommand,
  RecordWorksheetCheckCommandHandler,
} from '../application/worksheets/commands/RecordWorksheetCheck.ts';
import {
  ReturnWorksheetCommand,
  ReturnWorksheetCommandHandler,
} from '../application/worksheets/commands/ReturnWorksheet.ts';
import { ListWorksheetsQuery, ListWorksheetsQueryHandler } from '../application/worksheets/queries/ListWorksheets.ts';
import type { WorksheetDeps } from '../application/worksheets/WorksheetDeps.ts';
import { AsyncActorContext } from '../infrastructure/actor/AsyncActorContext.ts';
import { accessContext } from '../infrastructure/auth/AccessContext.ts';
import { parentsPassword } from '../infrastructure/auth/FileParentsPassword.ts';
import { parentsLock } from '../infrastructure/auth/ParentsLock.ts';
import { JsonPlanSettings } from '../infrastructure/catalogs/JsonPlanSettings.ts';
import { setMathPython } from '../infrastructure/claude/claude.ts';
import { CliClaudeRunner } from '../infrastructure/claude/CliClaudeRunner.ts';
import { installPlugin, requirementFiles } from '../infrastructure/claude/plugin.ts';
import { FileTopicContent } from '../infrastructure/content/FileTopicContent.ts';
import { eventLog } from '../infrastructure/events/JsonlEventLog.ts';
import { IbisSessions } from '../infrastructure/ibis/IbisSessions.ts';
import { contentLibrary } from '../infrastructure/ibis/library.ts';
import { recoverPractice } from '../infrastructure/ibis/PracticeEpisode.ts';
import { toJournal } from '../infrastructure/ibis/transcript.ts';
import { FileJobContent } from '../infrastructure/jobs/FileJobContent.ts';
import { JobRunner } from '../infrastructure/jobs/JobRunner.ts';
import { JsonJobRepository } from '../infrastructure/jobs/JsonJobRepository.ts';
import { fileKidStore } from '../infrastructure/kids/FileKidStore.ts';
import { appMode } from '../infrastructure/kids/SettingsAppMode.ts';
import { fileMaterialStore } from '../infrastructure/material/FileMaterialStore.ts';
import { JsonMaterialRepository } from '../infrastructure/material/JsonMaterialRepository.ts';
import { dataFolder } from '../infrastructure/persistence/DataFolder.ts';
import { JsonGoalRepository } from '../infrastructure/persistence/JsonGoalRepository.ts';
import { JsonSubjectRepository } from '../infrastructure/persistence/JsonSubjectRepository.ts';
import { JsonTopicRepository } from '../infrastructure/persistence/JsonTopicRepository.ts';
import { configDir } from '../infrastructure/persistence/location.ts';
import { migrate, MIGRATIONS } from '../infrastructure/persistence/migrations/index.ts';
import { HOME, LEGACY_HOME, listKids, removeLeftoverTemp } from '../infrastructure/persistence/storage.ts';
import { StorageLockManager } from '../infrastructure/persistence/StorageLockManager.ts';
import { FilePracticeRecord } from '../infrastructure/practice/FilePracticeRecord.ts';
import { runningPractices } from '../infrastructure/practice/FileRunningPractices.ts';
import { JsonProgressRepository } from '../infrastructure/practice/JsonProgressRepository.ts';
import { jsonSettings } from '../infrastructure/settings/JsonSettings.ts';
import { loadSettings, theme } from '../infrastructure/settings/settings.ts';
import { createTools, type Tools, type ToolsEngine } from '../infrastructure/setup/tools.ts';
import { consoleLogger } from '../infrastructure/system/ConsoleLogger.ts';
import { useMediator } from '../infrastructure/system/mediator.ts';
import { idGenerator, systemClock } from '../infrastructure/system/SystemClock.ts';
import { createUpdater, type UpdateEngine, type Updater } from '../infrastructure/updates/updates.ts';
import { fileWorksheets } from '../infrastructure/worksheets/FileWorksheets.ts';
import { JsonWorksheetRepository } from '../infrastructure/worksheets/JsonWorksheetRepository.ts';
import { type Register, viaMediator } from './ipc/channels.ts';
import { registerGoalChannels } from './ipc/goalChannels.ts';
import { registerIbisChannels } from './ipc/ibisChannels.ts';
import { registerJobChannels } from './ipc/jobChannels.ts';
import { registerKidChannels } from './ipc/kidChannels.ts';
import { registerMaterialChannels } from './ipc/materialChannels.ts';
import { recoverPracticeAlone, registerPracticeChannels } from './ipc/practiceChannels.ts';
import { registerSettingsChannels } from './ipc/settingsChannels.ts';
import { registerTopicChannels } from './ipc/topicChannels.ts';
import { ibisTools as toolsFor } from './mcp/ibisTools.ts';

// The window and what only Electron can do (infrastructure/electron/ElectronShell.ts).
export type Shell = IWindow &
  IAppLifecycle &
  IFileOpener &
  IPdfPrinter & { send(channel: string, ...args: unknown[]): void; openWindow(): void };

const NO_SHELL: Shell = {
  news() {},
  send() {},
  openWindow() {},
  version: () => '0.0.0',
  applyTheme() {},
  restart() {},
  pickFolder: async () => null,
  open() {},
  print: async () => Buffer.from(''),
};

let shell: Shell = NO_SHELL;
let tools: Tools | null = null;
let updater: Updater | null = null; // null while the data folder is missing (the settings cannot be saved)

const screen: Shell = {
  news: (area) => shell.news(area),
  send: (channel, ...args) => shell.send(channel, ...args),
  openWindow: () => shell.openWindow(),
  version: () => shell.version(),
  applyTheme: (t) => shell.applyTheme(t),
  restart: (ms) => shell.restart(ms),
  pickFolder: () => shell.pickFolder(),
  open: (file) => shell.open(file),
  print: (html) => shell.print(html),
};

const setupNow = (): Tools => {
  if (!tools) throw new Error('Claude Code setup is not plugged in');
  return tools;
};
const setup: IClaudeSetup = {
  view: () => setupNow().view(),
  check: () => setupNow().check(),
  install: () => setupNow().install(),
  login: () => setupNow().login(),
  sendCode: (code) => setupNow().sendCode(code),
  openLoginPage: () => setupNow().openLoginPage(),
  cancel: () => setupNow().cancel(),
  installPython: () => setupNow().installPython(),
  xcode: () => setupNow().xcode(),
  openPythonDownload: () => setupNow().openPythonDownload(),
  terminal: (kind) => setupNow().terminal(kind),
};
const updates: IUpdates = { current: () => updater };

// The tools of Ibis' MCP server: they send their requests as Ibis.
export const ibisTools = toolsFor(mediatorFor('ibis'));

const ibis = new IbisSessions(ibisTools, {
  push: (kidId, view) => screen.send('ibis', kidId, view),
  openPage: (kidId, page, focus) => screen.send('ibis-page', kidId, page, focus),
  print: (html) => screen.print(html),
  openFile: (file) => screen.open(file),
  news: () => screen.news('plan'),
  recheckClaude: () => {
    tools?.check().catch(() => {});
  }, // Ibis did not answer (find out why) or answers again (the panel clears its warning)
});

// Adults' material Claude read is approved through ApproveJob.
// A returned worksheet is saved through RecordWorksheetCheck and FailWorksheetCheck.
const runner = new JobRunner({
  claude: new CliClaudeRunner(),
  mode: appMode,
  approve: (kidId, jobId) => mediatorFor('app').send(ApproveJobCommand, { kidId, jobId }),
  recordCheck: (kidId, sheetId, items) =>
    mediatorFor('app').send(RecordWorksheetCheckCommand, { kidId, sheetId, items }),
  failCheck: (kidId, sheetId, error) => mediatorFor('app').send(FailWorksheetCheckCommand, { kidId, sheetId, error }),
});
export const jobRunner = (): JobRunner => runner;

function build(): { mediator: Mediator; actors: AsyncActorContext } {
  const actors = new AsyncActorContext(parentsLock);
  const goals = new JsonGoalRepository();
  const topics = new JsonTopicRepository();
  const content = new FileTopicContent();
  const subjects = new JsonSubjectRepository();
  const deps: GoalDeps = {
    goals,
    topics,
    subjects,
    planSettings: new JsonPlanSettings(),
    clock: systemClock,
    ids: idGenerator,
    actor: actors,
  };
  const topicDeps: TopicDeps = { topics, goals, content, subjects, clock: systemClock, ids: idGenerator };
  const progress = new JsonProgressRepository();
  const practiceDeps: PracticeDeps = {
    practices: runningPractices,
    record: new FilePracticeRecord(),
    progress,
    goals,
    topics,
    subjects,
    clock: systemClock,
  };
  const jobContent = new FileJobContent();
  const jobs = new JsonJobRepository(jobContent);
  const jobDeps: JobDeps = {
    jobs,
    content: jobContent,
    subjects,
    topics,
    topicContent: content,
    goals,
    mode: appMode,
    clock: systemClock,
    ids: idGenerator,
  };
  const access = accessContext(updates);
  const kidDeps: KidDeps = {
    kids: fileKidStore,
    profiles: progress,
    subjects,
    mode: appMode,
    ibis,
    jobs: runner,
    location: dataFolder,
    clock: systemClock,
  };
  const settingsDeps: SettingsDeps = {
    settings: jsonSettings,
    password: parentsPassword,
    lock: parentsLock,
    location: dataFolder,
    app: screen,
    mode: appMode,
    kids: fileKidStore,
    jobs: runner,
    window: screen,
    ibis,
    access,
    updates,
    setup,
    logger: consoleLogger,
  };
  const materials = new JsonMaterialRepository(jobs);
  const materialDeps: MaterialDeps = {
    materials,
    material: fileMaterialStore,
    jobs,
    runner,
    subjects,
    topics,
    topicContent: content,
    goals,
    clock: systemClock,
    ids: idGenerator,
    actor: actors,
  };
  const subjectDeps: SubjectDeps = { subjects };
  const worksheets = new JsonWorksheetRepository();
  const worksheetDeps: WorksheetDeps = {
    worksheets,
    files: fileWorksheets(screen),
    opener: screen,
    window: screen,
    subjects,
    topics,
    goals,
    progress,
    jobs,
    clock: systemClock,
    ids: idGenerator,
    actor: actors,
  };
  const ibisDeps: IbisDeps = { ibis, library: contentLibrary, topics, goals };
  const behaviors = standardBehaviors({
    logger: consoleLogger,
    actor: actors,
    folder: dataFolder,
    locks: new StorageLockManager(),
    // subjects first: a topic or a job never points to a subject that is not saved yet; topics before goals: a goal
    // never points to a topic that is not saved yet; the running practice last, so a practice is gone from its file
    // only once what it counted is saved; jobs after topics, so an approved job never points to a topic that is not
    // saved
    // material before jobs: an entry whose job was not saved shows as failed and the parents can withdraw it
    // jobs before worksheets: a crash in between leaves a returned sheet without its job, and the kid gives it back
    // again (the other way the sheet would stay "returned" with no job)
    participants: [subjects, topics, goals, progress, materials, jobs, worksheets, runningPractices],
    events: eventLog,
    eventHandlers: [
      new ContentFollowsTopicMerge(content),
      new GoalsFollowTopicMerge(goals),
      new StartQueuedJob(runner, screen),
    ],
    access,
  });
  const mediator = createMediator(
    [
      register(AddAppointmentCommand, new AddAppointmentCommandHandler(deps)),
      register(AddGoalCommand, new AddGoalCommandHandler(deps)),
      register(DeleteAppointmentCommand, new DeleteAppointmentCommandHandler(deps)),
      register(PlanGoalCommand, new PlanGoalCommandHandler(deps)),
      register(RemoveGoalCommand, new RemoveGoalCommandHandler(deps)),
      register(SetDayTimesCommand, new SetDayTimesCommandHandler(deps)),
      register(SetTopicLevelsCommand, new SetTopicLevelsCommandHandler(deps)),
      register(SyncAppointmentsCommand, new SyncAppointmentsCommandHandler(deps)),
      register(UpdateGoalCommand, new UpdateGoalCommandHandler(deps)),
      register(UpdatePlanStepCommand, new UpdatePlanStepCommandHandler(deps)),
      register(GetPlanQuery, new GetPlanQueryHandler(deps)),
      register(GetTodayQuery, new GetTodayQueryHandler(deps)),
      register(AddTopicCommand, new AddTopicCommandHandler(topicDeps)),
      register(MergeTopicsCommand, new MergeTopicsCommandHandler(topicDeps)),
      register(MoveMaterialCommand, new MoveMaterialCommandHandler(topicDeps)),
      register(RenameTopicCommand, new RenameTopicCommandHandler(topicDeps)),
      register(SetTopicStatusCommand, new SetTopicStatusCommandHandler(topicDeps)),
      register(GetPracticeScopeQuery, new GetPracticeScopeQueryHandler(topicDeps)),
      register(GetTopicStatsQuery, new GetTopicStatsQueryHandler(topicDeps)),
      register(FinishPracticeCommand, new FinishPracticeCommandHandler(practiceDeps)),
      register(NextTaskCommand, new NextTaskCommandHandler(practiceDeps)),
      register(StartPracticeCommand, new StartPracticeCommandHandler(practiceDeps)),
      register(SubmitAnswerCommand, new SubmitAnswerCommandHandler(practiceDeps)),
      register(ApproveJobCommand, new ApproveJobCommandHandler(jobDeps)),
      register(DecideJobCommand, new DecideJobCommandHandler(jobDeps)),
      register(AddKidCommand, new AddKidCommandHandler(kidDeps)),
      register(DrawAvatarCommand, new DrawAvatarCommandHandler(kidDeps)),
      register(RemoveKidCommand, new RemoveKidCommandHandler(kidDeps)),
      register(UpdateProfileCommand, new UpdateProfileCommandHandler(kidDeps)),
      register(ListKidsQuery, new ListKidsQueryHandler(kidDeps)),
      register(ListSessionsQuery, new ListSessionsQueryHandler(kidDeps)),
      register(ReadKidFileQuery, new ReadKidFileQueryHandler(kidDeps)),
      register(LogInCommand, new LogInCommandHandler(settingsDeps)),
      register(LogOutCommand, new LogOutCommandHandler(settingsDeps)),
      register(SetPasswordCommand, new SetPasswordCommandHandler(settingsDeps)),
      register(HasPasswordQuery, new HasPasswordQueryHandler(settingsDeps)),
      register(IsParentsOpenQuery, new IsParentsOpenQueryHandler(settingsDeps)),
      register(MoveFolderCommand, new MoveFolderCommandHandler(settingsDeps)),
      register(PickFolderCommand, new PickFolderCommandHandler(settingsDeps)),
      register(RetryFolderCommand, new RetryFolderCommandHandler(settingsDeps)),
      register(SetModeCommand, new SetModeCommandHandler(settingsDeps)),
      register(SetModelCommand, new SetModelCommandHandler(settingsDeps)),
      register(SetThemeCommand, new SetThemeCommandHandler(settingsDeps)),
      register(SetWeekStartCommand, new SetWeekStartCommandHandler(settingsDeps)),
      register(UseDefaultFolderCommand, new UseDefaultFolderCommandHandler(settingsDeps)),
      register(GetSettingsQuery, new GetSettingsQueryHandler(settingsDeps)),
      register(CheckForUpdatesCommand, new CheckForUpdatesCommandHandler(settingsDeps)),
      register(InstallUpdateCommand, new InstallUpdateCommandHandler(settingsDeps)),
      register(SetAutoUpdatesCommand, new SetAutoUpdatesCommandHandler(settingsDeps)),
      register(SetUpdateChannelCommand, new SetUpdateChannelCommandHandler(settingsDeps)),
      register(GetUpdatesQuery, new GetUpdatesQueryHandler(settingsDeps)),
      register(RunSetupStepCommand, new RunSetupStepCommandHandler(settingsDeps)),
      register(CheckSetupQuery, new CheckSetupQueryHandler(settingsDeps)),
      register(GetSetupQuery, new GetSetupQueryHandler(settingsDeps)),
      register(AddSubjectCommand, new AddSubjectCommandHandler(subjectDeps)),
      register(AddMaterialTextCommand, new AddMaterialTextCommandHandler(materialDeps)),
      register(CorrectMaterialCommand, new CorrectMaterialCommandHandler(materialDeps)),
      register(MakeExercisesCommand, new MakeExercisesCommandHandler(materialDeps)),
      register(RetryJobCommand, new RetryJobCommandHandler(materialDeps)),
      register(UploadMaterialCommand, new UploadMaterialCommandHandler(materialDeps)),
      register(WithdrawMaterialCommand, new WithdrawMaterialCommandHandler(materialDeps)),
      register(GetMaterialOverviewQuery, new GetMaterialOverviewQueryHandler(materialDeps)),
      register(ListInboxQuery, new ListInboxQueryHandler(materialDeps)),
      register(ListMaterialQuery, new ListMaterialQueryHandler(materialDeps)),
      register(ClarifyWorksheetItemCommand, new ClarifyWorksheetItemCommandHandler(worksheetDeps)),
      register(ComposeWorksheetCommand, new ComposeWorksheetCommandHandler(worksheetDeps)),
      register(CreateWorksheetCommand, new CreateWorksheetCommandHandler(worksheetDeps)),
      register(FailWorksheetCheckCommand, new FailWorksheetCheckCommandHandler(worksheetDeps)),
      register(RecordWorksheetCheckCommand, new RecordWorksheetCheckCommandHandler(worksheetDeps)),
      register(OpenWorksheetCommand, new OpenWorksheetCommandHandler(worksheetDeps)),
      register(ReturnWorksheetCommand, new ReturnWorksheetCommandHandler(worksheetDeps)),
      register(ListWorksheetsQuery, new ListWorksheetsQueryHandler(worksheetDeps)),
      register(ActInPracticeCommand, new ActInPracticeCommandHandler(ibisDeps)),
      register(AnswerIbisFormCommand, new AnswerIbisFormCommandHandler(ibisDeps)),
      register(AskDaysCommand, new AskDaysCommandHandler(ibisDeps)),
      register(AskTopicsCommand, new AskTopicsCommandHandler(ibisDeps)),
      register(ChooseSubjectCommand, new ChooseSubjectCommandHandler(ibisDeps)),
      register(CreateIbisWorksheetCommand, new CreateIbisWorksheetCommandHandler(ibisDeps)),
      register(FinishSessionCommand, new FinishSessionCommandHandler(ibisDeps)),
      register(KidSaysCommand, new KidSaysCommandHandler(ibisDeps)),
      register(OpenIbisCommand, new OpenIbisCommandHandler(ibisDeps)),
      register(OpenPageCommand, new OpenPageCommandHandler(ibisDeps)),
      register(PracticeSayCommand, new PracticeSayCommandHandler(ibisDeps)),
      register(SetIbisPageCommand, new SetIbisPageCommandHandler(ibisDeps)),
      register(ShowSolutionCommand, new ShowSolutionCommandHandler(ibisDeps)),
      register(ShowTaskCommand, new ShowTaskCommandHandler(ibisDeps)),
      register(ShowVariantCommand, new ShowVariantCommandHandler(ibisDeps)),
      register(StartIbisPracticeCommand, new StartIbisPracticeCommandHandler(ibisDeps)),
      register(StartPracticeFromTalkCommand, new StartPracticeFromTalkCommandHandler(ibisDeps)),
      register(TalkSayCommand, new TalkSayCommandHandler(ibisDeps)),
      register(WriteNoteCommand, new WriteNoteCommandHandler(ibisDeps)),
      register(GetIbisViewQuery, new GetIbisViewQueryHandler(ibisDeps)),
      register(GetLearnerQuery, new GetLearnerQueryHandler(ibisDeps)),
      register(GetTalkOverviewQuery, new GetTalkOverviewQueryHandler(ibisDeps)),
      register(ListDueWordsQuery, new ListDueWordsQueryHandler(ibisDeps)),
      register(ListIbisWorksheetsQuery, new ListIbisWorksheetsQueryHandler(ibisDeps)),
      register(ListPracticeTasksQuery, new ListPracticeTasksQueryHandler(ibisDeps)),
      register(ListPracticeWordsQuery, new ListPracticeWordsQueryHandler(ibisDeps)),
      register(ListTasksQuery, new ListTasksQueryHandler(ibisDeps)),
    ],
    behaviors,
  );
  return { mediator, actors };
}

let built: ReturnType<typeof build> | null = null;

export function mediatorFor(actor: Actor): Mediator {
  return {
    send(type, input) {
      built ??= build();
      const { mediator, actors } = built;
      return actors.run(actor, () => mediator.send(type, input));
    },
  };
}

useMediator(mediatorFor);

// Every channel of the window, each sending its request as the kid.
export function registerChannels(handle: Parameters<typeof viaMediator>[0]): void {
  const register: Register = viaMediator(handle);
  const kid = mediatorFor('kid');
  registerKidChannels(register, kid);
  registerSettingsChannels(register, kid);
  registerMaterialChannels(register, kid);
  registerIbisChannels(register, kid);
  registerGoalChannels(register, kid);
  registerTopicChannels(register, kid);
  registerPracticeChannels(register, kid);
  registerJobChannels(register, kid, () => screen.news('inbox'));
}

// Python for the skills' scripts lives in the app's config folder, not in the data folder: it belongs to this
// computer (about 110 MB), and backups or a move of the data folder should not copy it.
const PYTHON_VENV = path.join(configDir(), 'python');

export type Plugs = {
  shell: Shell;
  toolsEngine: ToolsEngine;
  updateEngine: () => { engine: UpdateEngine; available: boolean };
};

let startUpdates = (): void => {};

// What only Electron can do. Called once by index.ts before startApp().
export function plugIn(plugs: Plugs): void {
  shell = plugs.shell;
  const t = createTools(plugs.toolsEngine, (view) => screen.send('tools', view), {
    venv: PYTHON_VENV,
    requirements: requirementFiles,
  });
  tools = t;
  let claudeWasReady = false;
  t.onChange((view) => {
    setMathPython(t.mathPython()); // jobs with skills may run the skills' scripts from now on
    const ready = view.claude.state === 'ready';
    if (ready && !claudeWasReady) ibis.claudeReady(); // just installed or logged in: Ibis may start again at once
    if (view.claude.state !== 'checking') claudeWasReady = ready;
  });
  startUpdates = () => {
    const { engine, available } = plugs.updateEngine();
    updater = createUpdater({
      engine,
      available,
      appVersion: screen.version(),
      onChange: (view) => screen.send('update', view),
      canSave: () => !dataFolder.moving, // the old folder is being copied: lastCheck may wait
      // Asked right before the restart (a download can take minutes): a job of Claude must not be cut off.
      canInstall: () =>
        runner.busyJobs() > 0
          ? 'Claude arbeitet gerade noch an Material. Versuch es in ein paar Minuten nochmals.'
          : dataFolder.moving
            ? FOLDER_MOVING
            : null,
      beforeInstall: () => ibis.stopAll(), // a running practice is saved and goes on after the restart (see recoverPractice)
    });
    updater.start().catch((err) => consoleLogger.error('[updates]', err));
  };
}

// Ibis stops (a running practice is saved and goes on after a restart).
export function stopIbis(): void {
  ibis.stopAll();
}

export async function startApp(root: string): Promise<void> {
  // The chosen data folder is missing: open only the window with the message, touch no files.
  if (dataFolder.missing) return screen.openWindow();
  // Bring the data folder up to date before anything reads it. A failed migration never stops the app.
  await migrate({ home: HOME, legacyHome: LEGACY_HOME, appVersion: screen.version(), migrations: MIGRATIONS }).catch(
    (err) => consoleLogger.error('[migrations]', err),
  );
  await fs.mkdir(HOME, { recursive: true });
  await loadSettings(); // for kids or adults, the Claude model and the colours
  screen.applyTheme(theme());
  await installPlugin(root, HOME, process.platform === 'win32' ? null : PYTHON_VENV).catch(() => {});
  const app = mediatorFor('app');
  // Exams and homework from older versions (or entered elsewhere) get their goal and plan steps.
  for (const kid of await listKids()) {
    await app.send(SyncAppointmentsCommand, { kidId: kid.id }).catch(() => 0);
    await removeLeftoverTemp(kid.id).catch(() => 0);
    await recoverPractice(kid.id).catch(() => false); // a practice that was running when the app stopped is saved now
    await recoverPracticeAlone(app, kid.id).catch((e) => {
      consoleLogger.error('[practice] recovering a practice alone failed', e);
      return false;
    });
    await toJournal(kid.id).catch(() => 0); // a talk that was running when the app stopped (no note): its last messages go into the journal
  }
  // Usually a moment only: the window knows at once whether Claude Code is ready. At most 3 s (a hanging
  // `claude auth status`), then the window opens and gets the result when it comes.
  await Promise.race([tools?.check().catch(() => {}), new Promise((r) => setTimeout(r, 3000))]);
  screen.openWindow();
  startUpdates(); // looks for a newer version on GitHub soon, then every few hours
  // Jobs that were interrupted (crash, app closed while Claude was reading) start again.
  runner.resumeJobs(() => screen.news('inbox')).catch(() => {});
  // Adults: material that was left waiting (switched from kids, or the app stopped before approving) is approved now.
  runner.approveWaiting(() => screen.news('inbox')).catch(() => {});
}

// Before the app quits: the updater, the setup and Ibis stop.
export function stopApp(): void {
  updater?.stop();
  tools?.stop();
  ibis.stopAll();
}
