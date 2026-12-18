import fs from 'node:fs/promises';
import path from 'node:path';

import { daysBetween } from '../../shared/contracts/dates.ts';
import type { IAgent } from '../application/abstractions/IAgent.ts';
import type { IAppLifecycle } from '../application/abstractions/IAppLifecycle.ts';
import type { Actor } from '../application/abstractions/ICurrentActor.ts';
import type { IDomainEventHandler } from '../application/abstractions/IDomainEventHandler.ts';
import type { IFeedbackDesk } from '../application/abstractions/IFeedback.ts';
import type { IFigureImages } from '../application/abstractions/IFigureImages.ts';
import type { IFileOpener, IPdfPrinter } from '../application/abstractions/IFiles.ts';
import type { IJobNotices } from '../application/abstractions/IJobNotices.ts';
import type { ILogFiles } from '../application/abstractions/ILogFiles.ts';
import type { ILogger, LogArea } from '../application/abstractions/ILogger.ts';
import type { ILogViewer } from '../application/abstractions/ILogViewer.ts';
import type { IPictureScaler } from '../application/abstractions/IPictureScaler.ts';
import type { ISetup } from '../application/abstractions/ISetup.ts';
import type { IUpdates } from '../application/abstractions/IUpdater.ts';
import type { IWebPageOpener } from '../application/abstractions/IWebPageOpener.ts';
import type { IWindow } from '../application/abstractions/IWindow.ts';
import type { Mediator } from '../application/abstractions/Mediator.ts';
import { AfterCommitQueue } from '../application/behaviors/AfterCommitQueue.ts';
import { createMediator, register } from '../application/behaviors/createMediator.ts';
import { standardBehaviors } from '../application/behaviors/index.ts';
import { ibisEventText } from '../application/conversation/eventText.ts';
import type { ConversationPorts } from '../application/conversation/IbisHost.ts';
import { toJournal } from '../application/conversation/transcriptRules.ts';
import { CopyFeedbackCommand, CopyFeedbackCommandHandler } from '../application/feedback/commands/CopyFeedback.ts';
import {
  DiscardFeedbackCommand,
  DiscardFeedbackCommandHandler,
} from '../application/feedback/commands/DiscardFeedback.ts';
import {
  PrepareFeedbackCommand,
  PrepareFeedbackCommandHandler,
} from '../application/feedback/commands/PrepareFeedback.ts';
import { SendFeedbackCommand, SendFeedbackCommandHandler } from '../application/feedback/commands/SendFeedback.ts';
import {
  ShowFeedbackFilesCommand,
  ShowFeedbackFilesCommandHandler,
} from '../application/feedback/commands/ShowFeedbackFiles.ts';
import {
  SubmitFeedbackCommand,
  SubmitFeedbackCommandHandler,
} from '../application/feedback/commands/SubmitFeedback.ts';
import type { FeedbackDeps } from '../application/feedback/FeedbackDeps.ts';
import {
  GetFeedbackDraftQuery,
  GetFeedbackDraftQueryHandler,
} from '../application/feedback/queries/GetFeedbackDraft.ts';
import {
  ListFeedbackDraftsQuery,
  ListFeedbackDraftsQueryHandler,
} from '../application/feedback/queries/ListFeedbackDrafts.ts';
import { AddAppointmentCommand, AddAppointmentCommandHandler } from '../application/goals/commands/AddAppointment.ts';
import { AddGoalCommand, AddGoalCommandHandler } from '../application/goals/commands/AddGoal.ts';
import {
  DeleteAppointmentCommand,
  DeleteAppointmentCommandHandler,
} from '../application/goals/commands/DeleteAppointment.ts';
import { PlanGoalCommand, PlanGoalCommandHandler } from '../application/goals/commands/PlanGoal.ts';
import { RemoveGoalCommand, RemoveGoalCommandHandler } from '../application/goals/commands/RemoveGoal.ts';
import { SetDayTimesCommand, SetDayTimesCommandHandler } from '../application/goals/commands/SetDayTimes.ts';
import {
  SyncAppointmentsCommand,
  SyncAppointmentsCommandHandler,
} from '../application/goals/commands/SyncAppointments.ts';
import { UpdateGoalCommand, UpdateGoalCommandHandler } from '../application/goals/commands/UpdateGoal.ts';
import { UpdatePlanStepCommand, UpdatePlanStepCommandHandler } from '../application/goals/commands/UpdatePlanStep.ts';
import type { GoalDeps } from '../application/goals/GoalDeps.ts';
import { PlanSettingsReader } from '../application/goals/PlanSettingsReader.ts';
import { GetGoalReadinessQuery, GetGoalReadinessQueryHandler } from '../application/goals/queries/GetGoalReadiness.ts';
import { GetPlanQuery, GetPlanQueryHandler } from '../application/goals/queries/GetPlan.ts';
import { GetPlanViewQuery, GetPlanViewQueryHandler } from '../application/goals/queries/GetPlanView.ts';
import { GetTodayQuery, GetTodayQueryHandler } from '../application/goals/queries/GetToday.ts';
import { ResolveScopeQuery, ResolveScopeQueryHandler } from '../application/goals/queries/ResolveScope.ts';
import { HandOverIbisEventsCommand } from '../application/ibis/commands/HandOverIbisEvents.ts';
import type { IbisDeps } from '../application/ibis/IbisDeps.ts';
import { ApproveJobCommand, ApproveJobCommandHandler } from '../application/jobs/commands/ApproveJob.ts';
import { CancelJobCommand, CancelJobCommandHandler } from '../application/jobs/commands/CancelJob.ts';
import { DecideJobCommand, DecideJobCommandHandler } from '../application/jobs/commands/DecideJob.ts';
import { FailJobCommand, FailJobCommandHandler } from '../application/jobs/commands/FailJob.ts';
import { FinishCheckJobCommand, FinishCheckJobCommandHandler } from '../application/jobs/commands/FinishCheckJob.ts';
import {
  RecordHomeworkReadingCommand,
  RecordHomeworkReadingCommandHandler,
} from '../application/jobs/commands/RecordHomeworkReading.ts';
import {
  RecordJobProgressCommand,
  RecordJobProgressCommandHandler,
} from '../application/jobs/commands/RecordJobProgress.ts';
import { RecordJobResultCommand, RecordJobResultCommandHandler } from '../application/jobs/commands/RecordJobResult.ts';
import { RetryJobCommand, RetryJobCommandHandler } from '../application/jobs/commands/RetryJob.ts';
import { StartJobRunCommand, StartJobRunCommandHandler } from '../application/jobs/commands/StartJobRun.ts';
import { StartQueuedJob } from '../application/jobs/eventHandlers/StartQueuedJob.ts';
import type { JobDeps } from '../application/jobs/JobDeps.ts';
import { jobNotice } from '../application/jobs/jobNotice.ts';
import {
  GetExercisesPromptQuery,
  GetExercisesPromptQueryHandler,
} from '../application/jobs/queries/GetExercisesPrompt.ts';
import { GetJobTimingsQuery, GetJobTimingsQueryHandler } from '../application/jobs/queries/GetJobTimings.ts';
import {
  GetMaterialPromptQuery,
  GetMaterialPromptQueryHandler,
} from '../application/jobs/queries/GetMaterialPrompt.ts';
import {
  GetRevisionPromptQuery,
  GetRevisionPromptQueryHandler,
} from '../application/jobs/queries/GetRevisionPrompt.ts';
import { ListOpenJobsQuery, ListOpenJobsQueryHandler } from '../application/jobs/queries/ListOpenJobs.ts';
import { AddKidCommand, AddKidCommandHandler } from '../application/kids/commands/AddKid.ts';
import {
  CancelAvatarDrawingCommand,
  CancelAvatarDrawingCommandHandler,
} from '../application/kids/commands/CancelAvatarDrawing.ts';
import { DrawAvatarCommand, DrawAvatarCommandHandler } from '../application/kids/commands/DrawAvatar.ts';
import { KeepAvatarCommand, KeepAvatarCommandHandler } from '../application/kids/commands/KeepAvatar.ts';
import { RemoveAvatarCommand, RemoveAvatarCommandHandler } from '../application/kids/commands/RemoveAvatar.ts';
import { RemoveKidCommand, RemoveKidCommandHandler } from '../application/kids/commands/RemoveKid.ts';
import { UpdateProfileCommand, UpdateProfileCommandHandler } from '../application/kids/commands/UpdateProfile.ts';
import type { KidDeps } from '../application/kids/KidDeps.ts';
import { ListKidsQuery, ListKidsQueryHandler } from '../application/kids/queries/ListKids.ts';
import { ListSessionsQuery, ListSessionsQueryHandler } from '../application/kids/queries/ListSessions.ts';
import { ReadKidFileQuery, ReadKidFileQueryHandler } from '../application/kids/queries/ReadKidFile.ts';
import type { LessonDeps } from '../application/lessons/LessonDeps.ts';
import { MarkStartupCommand, MarkStartupCommandHandler } from '../application/logging/commands/MarkStartup.ts';
import { OpenLogCommand, OpenLogCommandHandler } from '../application/logging/commands/OpenLog.ts';
import { OpenLogViewerCommand, OpenLogViewerCommandHandler } from '../application/logging/commands/OpenLogViewer.ts';
import {
  ReportRendererErrorCommand,
  ReportRendererErrorCommandHandler,
} from '../application/logging/commands/ReportRendererError.ts';
import { SaveLogCommand, SaveLogCommandHandler } from '../application/logging/commands/SaveLog.ts';
import type { LoggingDeps } from '../application/logging/LoggingDeps.ts';
import { ReadLogQuery, ReadLogQueryHandler } from '../application/logging/queries/ReadLog.ts';
import {
  AddMaterialTextCommand,
  AddMaterialTextCommandHandler,
} from '../application/material/commands/AddMaterialText.ts';
import {
  CorrectMaterialCommand,
  CorrectMaterialCommandHandler,
} from '../application/material/commands/CorrectMaterial.ts';
import { MakeExercisesCommand, MakeExercisesCommandHandler } from '../application/material/commands/MakeExercises.ts';
import {
  RemoveMaterialFileCommand,
  RemoveMaterialFileCommandHandler,
} from '../application/material/commands/RemoveMaterialFile.ts';
import {
  ReplaceMaterialFileCommand,
  ReplaceMaterialFileCommandHandler,
} from '../application/material/commands/ReplaceMaterialFile.ts';
import {
  ReportRepresentationMismatchCommand,
  ReportRepresentationMismatchCommandHandler,
} from '../application/material/commands/ReportRepresentationMismatch.ts';
import {
  UploadHomeworkCommand,
  UploadHomeworkCommandHandler,
} from '../application/material/commands/UploadHomework.ts';
import {
  UploadMaterialCommand,
  UploadMaterialCommandHandler,
} from '../application/material/commands/UploadMaterial.ts';
import {
  WithdrawMaterialCommand,
  WithdrawMaterialCommandHandler,
} from '../application/material/commands/WithdrawMaterial.ts';
import { MakeExercisesFromHomework } from '../application/material/eventHandlers/MakeExercisesFromHomework.ts';
import type { MaterialDeps } from '../application/material/MaterialDeps.ts';
import {
  GetMaterialOverviewQuery,
  GetMaterialOverviewQueryHandler,
} from '../application/material/queries/GetMaterialOverview.ts';
import {
  GetMaterialPreviewQuery,
  GetMaterialPreviewQueryHandler,
} from '../application/material/queries/GetMaterialPreview.ts';
import { GetPhotoReadingQuery, GetPhotoReadingQueryHandler } from '../application/material/queries/GetPhotoReading.ts';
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
import { ListenCommand, ListenCommandHandler } from '../application/practice/commands/Listen.ts';
import { NextTaskCommand, NextTaskCommandHandler } from '../application/practice/commands/NextTask.ts';
import { StartPracticeCommand, StartPracticeCommandHandler } from '../application/practice/commands/StartPractice.ts';
import { SubmitAnswerCommand, SubmitAnswerCommandHandler } from '../application/practice/commands/SubmitAnswer.ts';
import type { PracticeDeps } from '../application/practice/PracticeDeps.ts';
import {
  DrawRepresentationQuery,
  DrawRepresentationQueryHandler,
} from '../application/representations/queries/DrawRepresentation.ts';
import {
  FindRepresentationsQuery,
  FindRepresentationsQueryHandler,
} from '../application/representations/queries/FindRepresentations.ts';
import {
  GetRepresentationStatsQuery,
  GetRepresentationStatsQueryHandler,
} from '../application/representations/queries/GetRepresentationStats.ts';
import {
  GetTaskOriginalQuery,
  GetTaskOriginalQueryHandler,
} from '../application/representations/queries/GetTaskOriginal.ts';
import type { RepresentationDeps } from '../application/representations/RepresentationDeps.ts';
import { MoveFolderCommand, MoveFolderCommandHandler } from '../application/settings/commands/MoveFolder.ts';
import {
  OpenVoiceSettingsCommand,
  OpenVoiceSettingsCommandHandler,
} from '../application/settings/commands/OpenVoiceSettings.ts';
import { PickFolderCommand, PickFolderCommandHandler } from '../application/settings/commands/PickFolder.ts';
import { RetryFolderCommand, RetryFolderCommandHandler } from '../application/settings/commands/RetryFolder.ts';
import { SetAgentsCommand, SetAgentsCommandHandler } from '../application/settings/commands/SetAgents.ts';
import {
  SetLessonApprovalCommand,
  SetLessonApprovalCommandHandler,
} from '../application/settings/commands/SetLessonApproval.ts';
import { SetModeCommand, SetModeCommandHandler } from '../application/settings/commands/SetMode.ts';
import {
  SetPracticeAmountsCommand,
  SetPracticeAmountsCommandHandler,
} from '../application/settings/commands/SetPracticeAmounts.ts';
import { SetRewardsCommand, SetRewardsCommandHandler } from '../application/settings/commands/SetRewards.ts';
import {
  SetSourceSearchCommand,
  SetSourceSearchCommandHandler,
} from '../application/settings/commands/SetSourceSearch.ts';
import { SetThemeCommand, SetThemeCommandHandler } from '../application/settings/commands/SetTheme.ts';
import { SetWeekStartCommand, SetWeekStartCommandHandler } from '../application/settings/commands/SetWeekStart.ts';
import {
  UseDefaultFolderCommand,
  UseDefaultFolderCommandHandler,
} from '../application/settings/commands/UseDefaultFolder.ts';
import { GetAgentsQuery, GetAgentsQueryHandler } from '../application/settings/queries/GetAgents.ts';
import { GetSettingsQuery, GetSettingsQueryHandler } from '../application/settings/queries/GetSettings.ts';
import type { SettingsDeps } from '../application/settings/SettingsDeps.ts';
import {
  CheckAgentUsageCommand,
  CheckAgentUsageCommandHandler,
} from '../application/setup/commands/CheckAgentUsage.ts';
import { CheckSetupCommand, CheckSetupCommandHandler } from '../application/setup/commands/CheckSetup.ts';
import { ChooseAgentCommand, ChooseAgentCommandHandler } from '../application/setup/commands/ChooseAgent.ts';
import { RunSetupStepCommand, RunSetupStepCommandHandler } from '../application/setup/commands/RunSetupStep.ts';
import { TestAgentCommand, TestAgentCommandHandler } from '../application/setup/commands/TestAgent.ts';
import { GetSetupQuery, GetSetupQueryHandler } from '../application/setup/queries/GetSetup.ts';
import { RunSkillScriptQuery, RunSkillScriptQueryHandler } from '../application/skills/queries/RunSkillScript.ts';
import type { SourceDeps } from '../application/sources/SourceDeps.ts';
import { AddSubjectCommand, AddSubjectCommandHandler } from '../application/subjects/commands/AddSubject.ts';
import { ChooseVoiceCommand, ChooseVoiceCommandHandler } from '../application/subjects/commands/ChooseVoice.ts';
import { SetListeningCommand, SetListeningCommandHandler } from '../application/subjects/commands/SetListening.ts';
import {
  SetSubjectLanguagesCommand,
  SetSubjectLanguagesCommandHandler,
} from '../application/subjects/commands/SetSubjectLanguages.ts';
import type { SubjectDeps } from '../application/subjects/SubjectDeps.ts';
import { AddTopicCommand, AddTopicCommandHandler } from '../application/topics/commands/AddTopic.ts';
import { MergeTopicsCommand, MergeTopicsCommandHandler } from '../application/topics/commands/MergeTopics.ts';
import { MoveMaterialCommand, MoveMaterialCommandHandler } from '../application/topics/commands/MoveMaterial.ts';
import { RenameTopicCommand, RenameTopicCommandHandler } from '../application/topics/commands/RenameTopic.ts';
import { SetTopicMethodCommand, SetTopicMethodCommandHandler } from '../application/topics/commands/SetTopicMethod.ts';
import { SetTopicStatusCommand, SetTopicStatusCommandHandler } from '../application/topics/commands/SetTopicStatus.ts';
import { ContentFollowsTopicMerge } from '../application/topics/eventHandlers/ContentFollowsTopicMerge.ts';
import { GoalsFollowTopicMerge } from '../application/topics/eventHandlers/GoalsFollowTopicMerge.ts';
import { GetContentCountsQuery, GetContentCountsQueryHandler } from '../application/topics/queries/GetContentCounts.ts';
import { GetPracticeScopeQuery, GetPracticeScopeQueryHandler } from '../application/topics/queries/GetPracticeScope.ts';
import {
  GetPracticeScopesQuery,
  GetPracticeScopesQueryHandler,
} from '../application/topics/queries/GetPracticeScopes.ts';
import { GetTopicDetailsQuery, GetTopicDetailsQueryHandler } from '../application/topics/queries/GetTopicDetails.ts';
import { GetTopicsQuery, GetTopicsQueryHandler } from '../application/topics/queries/GetTopics.ts';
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
  AddWorksheetPhotosCommand,
  AddWorksheetPhotosCommandHandler,
} from '../application/worksheets/commands/AddWorksheetPhotos.ts';
import {
  ChangeSheetFeedbackCommand,
  ChangeSheetFeedbackCommandHandler,
} from '../application/worksheets/commands/ChangeSheetFeedback.ts';
import {
  ClarifyWorksheetItemCommand,
  ClarifyWorksheetItemCommandHandler,
} from '../application/worksheets/commands/ClarifyWorksheetItem.ts';
import {
  ComposeWorksheetCommand,
  ComposeWorksheetCommandHandler,
} from '../application/worksheets/commands/ComposeWorksheet.ts';
import {
  CorrectWorksheetReadingCommand,
  CorrectWorksheetReadingCommandHandler,
} from '../application/worksheets/commands/CorrectWorksheetReading.ts';
import {
  CreateWorksheetCommand,
  CreateWorksheetCommandHandler,
} from '../application/worksheets/commands/CreateWorksheet.ts';
import {
  FailWorksheetCheckCommand,
  FailWorksheetCheckCommandHandler,
} from '../application/worksheets/commands/FailWorksheetCheck.ts';
import {
  GiveSheetFeedbackCommand,
  GiveSheetFeedbackCommandHandler,
} from '../application/worksheets/commands/GiveSheetFeedback.ts';
import { OpenWorksheetCommand, OpenWorksheetCommandHandler } from '../application/worksheets/commands/OpenWorksheet.ts';
import {
  RecordSheetDiagnosisCommand,
  RecordSheetDiagnosisCommandHandler,
} from '../application/worksheets/commands/RecordSheetDiagnosis.ts';
import {
  RecordWorksheetCheckCommand,
  RecordWorksheetCheckCommandHandler,
} from '../application/worksheets/commands/RecordWorksheetCheck.ts';
import {
  RemoveSheetFeedbackCommand,
  RemoveSheetFeedbackCommandHandler,
} from '../application/worksheets/commands/RemoveSheetFeedback.ts';
import {
  RemoveWorksheetCommand,
  RemoveWorksheetCommandHandler,
} from '../application/worksheets/commands/RemoveWorksheet.ts';
import {
  ReturnWorksheetCommand,
  ReturnWorksheetCommandHandler,
} from '../application/worksheets/commands/ReturnWorksheet.ts';
import {
  GetSheetDiagnosisPromptQuery,
  GetSheetDiagnosisPromptQueryHandler,
} from '../application/worksheets/queries/GetSheetDiagnosisPrompt.ts';
import {
  GetWorksheetCheckPromptQuery,
  GetWorksheetCheckPromptQueryHandler,
} from '../application/worksheets/queries/GetWorksheetCheckPrompt.ts';
import {
  GetWorksheetResultQuery,
  GetWorksheetResultQueryHandler,
} from '../application/worksheets/queries/GetWorksheetResult.ts';
import {
  ListSheetFeedbackQuery,
  ListSheetFeedbackQueryHandler,
} from '../application/worksheets/queries/ListSheetFeedback.ts';
import { ListWorksheetsQuery, ListWorksheetsQueryHandler } from '../application/worksheets/queries/ListWorksheets.ts';
import type { WorksheetDeps } from '../application/worksheets/WorksheetDeps.ts';
import { RecordFollowsMissionChange } from '../application/workspace/eventHandlers/RecordFollowsMissionChange.ts';
import type { WorkspaceDeps } from '../application/workspace/WorkspaceDeps.ts';
import type { AgentId } from '../domain/agents/types.ts';
import { FlashcardBox } from '../domain/methods/FlashcardBox.ts';
import { MethodToolbox } from '../domain/methods/MethodToolbox.ts';
import { AsyncActorContext } from '../infrastructure/actor/AsyncActorContext.ts';
import { sandboxFor } from '../infrastructure/agents/antigravity/agySandbox.ts';
import { AntigravityAgent } from '../infrastructure/agents/antigravity/AntigravityAgent.ts';
import { antigravityAgentSetup } from '../infrastructure/agents/antigravity/AntigravityAgentSetup.ts';
import { ClaudeAgent } from '../infrastructure/agents/claude/ClaudeAgent.ts';
import { claudeAgentSetup } from '../infrastructure/agents/claude/ClaudeAgentSetup.ts';
import { CodexAgent } from '../infrastructure/agents/codex/CodexAgent.ts';
import { codexAgentSetup } from '../infrastructure/agents/codex/CodexAgentSetup.ts';
import { codexSandboxFor } from '../infrastructure/agents/codex/codexSandbox.ts';
import { type Programs, programs as computer } from '../infrastructure/agents/programs.ts';
import { AgentLimits } from '../infrastructure/agents/roster/AgentLimits.ts';
import { AgentRoster } from '../infrastructure/agents/roster/AgentRoster.ts';
import { withForcedLimit } from '../infrastructure/agents/roster/forcedLimit.ts';
import { installSkillStore, requirementFiles, skillScriptsRoot } from '../infrastructure/agents/skillStore.ts';
import { accessContext } from '../infrastructure/auth/AccessContext.ts';
import { parentsPassword } from '../infrastructure/auth/FileParentsPassword.ts';
import { parentsLock } from '../infrastructure/auth/ParentsLock.ts';
import { JsonDayTimesRepository } from '../infrastructure/catalogs/JsonDayTimesRepository.ts';
import { JsonContentRepository } from '../infrastructure/content/JsonContentRepository.ts';
import { FileIbisEvents } from '../infrastructure/events/FileIbisEvents.ts';
import { JsonlEventLog } from '../infrastructure/events/JsonlEventLog.ts';
import { FileFeedbackStore } from '../infrastructure/feedback/FileFeedbackStore.ts';
import { MemoryFeedbackCaptures } from '../infrastructure/feedback/MemoryFeedbackCaptures.ts';
import { FileJournal } from '../infrastructure/ibis/FileJournal.ts';
import { fileTranscript } from '../infrastructure/ibis/FileTranscript.ts';
import { IbisSessions } from '../infrastructure/ibis/IbisSessions.ts';
import { AgentWork } from '../infrastructure/jobs/AgentWork.ts';
import { JsonJobRepository } from '../infrastructure/jobs/JsonJobRepository.ts';
import { fileKidStore } from '../infrastructure/kids/FileKidStore.ts';
import { appMode } from '../infrastructure/kids/SettingsAppMode.ts';
import { FileSheetPrinter } from '../infrastructure/lessons/FileSheetPrinter.ts';
import { kidFolderNames } from '../infrastructure/logging/kidFolders.ts';
import { FileMaterialStore } from '../infrastructure/material/FileMaterialStore.ts';
import { JsonMaterialRepository } from '../infrastructure/material/JsonMaterialRepository.ts';
import { dataFolder } from '../infrastructure/persistence/DataFolder.ts';
import { JsonAvatarRepository } from '../infrastructure/persistence/JsonAvatarRepository.ts';
import { JsonGlossaryRepository } from '../infrastructure/persistence/JsonGlossaryRepository.ts';
import { JsonGoalRepository } from '../infrastructure/persistence/JsonGoalRepository.ts';
import { JsonLearningRecordRepository } from '../infrastructure/persistence/JsonLearningRecordRepository.ts';
import { JsonLessonRepository } from '../infrastructure/persistence/JsonLessonRepository.ts';
import { JsonMissionRepository } from '../infrastructure/persistence/JsonMissionRepository.ts';
import { JsonNoteRepository } from '../infrastructure/persistence/JsonNoteRepository.ts';
import { JsonReferenceRepository } from '../infrastructure/persistence/JsonReferenceRepository.ts';
import { JsonSelfRatingRepository } from '../infrastructure/persistence/JsonSelfRatingRepository.ts';
import { JsonSourceNotesRepository } from '../infrastructure/persistence/JsonSourceNotesRepository.ts';
import { JsonSubjectRepository } from '../infrastructure/persistence/JsonSubjectRepository.ts';
import { JsonTopicRepository } from '../infrastructure/persistence/JsonTopicRepository.ts';
import { configDir } from '../infrastructure/persistence/location.ts';
import { migrate, MIGRATIONS } from '../infrastructure/persistence/migrations/index.ts';
import { HOME, LEGACY_HOME, removeLeftoverTemp } from '../infrastructure/persistence/storage.ts';
import { StorageLockManager } from '../infrastructure/persistence/StorageLockManager.ts';
import { runningPractices } from '../infrastructure/practice/FileRunningPractices.ts';
import { JsonLearningStateRepository } from '../infrastructure/practice/JsonLearningStateRepository.ts';
import { JsonProgressRepository } from '../infrastructure/practice/JsonProgressRepository.ts';
import { JsonSessionRepository } from '../infrastructure/practice/JsonSessionRepository.ts';
import { PracticeRecord } from '../infrastructure/practice/PracticeRecord.ts';
import { JsonRepresentationLibrary } from '../infrastructure/representations/JsonRepresentationLibrary.ts';
import { jsonSettings } from '../infrastructure/settings/JsonSettings.ts';
import { loadSettings, theme } from '../infrastructure/settings/settings.ts';
import type { ToolsEngine } from '../infrastructure/setup/setupEngine.ts';
import { createTools, type Tools } from '../infrastructure/setup/tools.ts';
import { SandboxSkillScripts } from '../infrastructure/skills/SandboxSkillScripts.ts';
import { episodeKeys } from '../infrastructure/system/episodeKeys.ts';
import { setPathReady } from '../infrastructure/system/shellPath.ts';
import { startupTimeline } from '../infrastructure/system/StartupTimeline.ts';
import { appLogger } from '../infrastructure/system/SwitchableLogger.ts';
import { idGenerator, systemClock, systemStopwatch } from '../infrastructure/system/SystemClock.ts';
import { createUpdater, type UpdateEngine, type Updater } from '../infrastructure/updates/updates.ts';
import { FileWorksheets } from '../infrastructure/worksheets/FileWorksheets.ts';
import { JsonWorksheetRepository } from '../infrastructure/worksheets/JsonWorksheetRepository.ts';
import { ibisHandlers } from './handlers/ibisHandlers.ts';
import { lessonEventHandlers, lessonHandlers } from './handlers/lessonHandlers.ts';
import { sourceHandlers } from './handlers/sourceHandlers.ts';
import { workspaceHandlers } from './handlers/workspaceHandlers.ts';
import { type Register, viaMediator } from './ipc/channels.ts';
import { registerFeedbackChannels } from './ipc/feedbackChannels.ts';
import { registerGoalChannels } from './ipc/goalChannels.ts';
import { registerIbisChannels } from './ipc/ibisChannels.ts';
import { registerJobChannels } from './ipc/jobChannels.ts';
import { registerKidChannels } from './ipc/kidChannels.ts';
import { registerLessonChannels } from './ipc/lessonChannels.ts';
import { registerLogChannels } from './ipc/logChannels.ts';
import { registerMaterialChannels } from './ipc/materialChannels.ts';
import { registerPracticeChannels } from './ipc/practiceChannels.ts';
import { registerSettingsChannels } from './ipc/settingsChannels.ts';
import { registerTopicChannels } from './ipc/topicChannels.ts';
import { registerWorksheetChannels } from './ipc/worksheetChannels.ts';
import { registerWorkspaceChannels } from './ipc/workspaceChannels.ts';
import { JobWorker } from './jobs/JobWorker.ts';
import { ibisTools as toolsFor } from './mcp/ibisTools.ts';
import { KidGate } from './startup/KidGate.ts';
import { Startup } from './startup/Startup.ts';

export type Shell = IWindow &
  IJobNotices &
  IAppLifecycle &
  IFileOpener &
  IPdfPrinter &
  IFeedbackDesk &
  ILogViewer &
  IWebPageOpener & { send(channel: string, ...args: unknown[]): void; openWindow(): void };

// Why: tests import this file without Electron; index.ts plugs the real shell in with plugIn().
const NO_SHELL: Shell = {
  news() {},
  jobEnded() {},
  send() {},
  openWindow() {},
  version: () => '0.0.0',
  applyTheme() {},
  restart() {},
  openVoiceSettings: async () => false,
  pickFolder: async () => null,
  saveFileAs: async () => null,
  open() {},
  print: async () => Buffer.from(''),
  captureWindow: async () => null,
  osVersion: () => '',
  copyImage: async () => {},
  copyText: async () => {},
  openIssue: async () => {},
  openWebPage: async () => {},
  showFolder() {},
  showLogViewer() {},
};

// Why: drawing needs Electron; tests and the start before plugIn() get a clear error instead.
const NO_IMAGES: IFigureImages = {
  draw: () => Promise.reject(new Error('Drawing is not available here; go on without the comparison.')),
  crop: async () => null,
};

// Why: scaling needs Electron; tests and the start before plugIn() show the photo as a file to open.
const NO_PICTURES: IPictureScaler = { scale: async () => null };

let shell: Shell = NO_SHELL;
let figureImages: IFigureImages = NO_IMAGES;
const images: IFigureImages = {
  draw: (scene) => figureImages.draw(scene),
  crop: (kidId, file, box) => figureImages.crop(kidId, file, box),
};
let pictureScaler: IPictureScaler = NO_PICTURES;
const pictures: IPictureScaler = { scale: (file, maxSide) => pictureScaler.scale(file, maxSide) };
let tools: Tools | null = null;
let updater: Updater | null = null;

const screen: Shell = {
  news: (area) => shell.news(area),
  jobEnded: (note, notice) => shell.jobEnded(note, notice),
  send: (channel, ...args) => shell.send(channel, ...args),
  openWindow: () => shell.openWindow(),
  version: () => shell.version(),
  applyTheme: (t) => shell.applyTheme(t),
  restart: (ms) => shell.restart(ms),
  openVoiceSettings: () => shell.openVoiceSettings(),
  pickFolder: () => shell.pickFolder(),
  saveFileAs: (name) => shell.saveFileAs(name),
  open: (file) => shell.open(file),
  print: (html, options) => shell.print(html, options),
  captureWindow: () => shell.captureWindow(),
  osVersion: () => shell.osVersion(),
  copyImage: (png) => shell.copyImage(png),
  copyText: (text) => shell.copyText(text),
  openIssue: (url) => shell.openIssue(url),
  openWebPage: (url) => shell.openWebPage(url),
  showFolder: (folder) => shell.showFolder(folder),
  showLogViewer: () => shell.showLogViewer(),
};

const skillScripts = new SandboxSkillScripts({
  python: () => tools?.mathPython() ?? null,
  skillsRoot: skillScriptsRoot,
});

const allowsScripts = () => skillScripts.available();
// Why Antigravity and Codex only with their sandbox: outside of it an agent could read and write every file of the
// user (ADR-034, ADR-037).
const agentAdapters: Partial<Record<AgentId, IAgent>> = {
  claude: withForcedLimit('claude', new ClaudeAgent({ skillScripts: allowsScripts })),
  ...(sandboxFor()
    ? { antigravity: withForcedLimit('antigravity', new AntigravityAgent({ skillScripts: allowsScripts })) }
    : {}),
  ...(codexSandboxFor() ? { codex: withForcedLimit('codex', new CodexAgent({ skillScripts: allowsScripts })) } : {}),
};
const runnableAgents = Object.keys(agentAdapters) as AgentId[];
const agentLimits = new AgentLimits();

const recheckAgents = (): void => {
  tools?.check().catch(warnFailure('setup', 'agents.recheck.failed'));
};

const roster = new AgentRoster({
  agents: agentAdapters,
  list: () => jsonSettings.agents(),
  // Why without the setup too: a job of a test or a script may run before the setup is plugged in.
  stateOf: (id) => tools?.stateOf(id) ?? 'checking',
  limits: agentLimits,
  programOf: (id) => agentSetups.find((s) => s.id === id)?.label ?? id,
  usage: async (id) => (await tools?.usage(id)) ?? { known: false, buckets: [] },
  recheck: recheckAgents,
  logger: appLogger,
});
let pluggedAgent: IAgent | null = null;

// Why a forwarding agent: the jobs and the conversations are made once, and a test plugs in its own agent later.
const agent: IAgent = {
  get capabilities() {
    return (pluggedAgent ?? roster).capabilities;
  },
  wording: roster.wording,
  ask: (task) => (pluggedAgent ?? roster).ask(task),
  converse: (job) => (pluggedAgent ?? roster).converse(job),
};

const setupNow = (): Tools => {
  if (!tools) throw new Error('The setup is not plugged in');
  return tools;
};
const setup: ISetup = {
  view: () => setupNow().view(),
  check: () => setupNow().check(),
  agentsChanged: () => setupNow().agentsChanged(),
  install: (id) => setupNow().install(id),
  update: (id) => setupNow().update(id),
  login: (id, withCode) => setupNow().login(id, withCode),
  sendCode: (code) => setupNow().sendCode(code),
  openLoginPage: () => setupNow().openLoginPage(),
  cancel: () => setupNow().cancel(),
  terminal: (id, kind) => setupNow().terminal(id, kind),
  testCall: (id) => setupNow().testCall(id),
  usage: (id) => setupNow().usage(id),
  python: {
    install: () => setupNow().python.install(),
    xcode: () => setupNow().python.xcode(),
    openDownload: () => setupNow().python.openDownload(),
  },
};

// Why forwarding: the setups are made once, and tests plug in a computer without any agent.
let pluggedPrograms: Programs = computer;
const setupPrograms: Programs = {
  get platform() {
    return pluggedPrograms.platform;
  },
  run: (cmd, args, timeoutMs, env) => pluggedPrograms.run(cmd, args, timeoutMs, env),
  which: (name) => pluggedPrograms.which(name),
};
const agentSetups = [
  claudeAgentSetup(process.env, setupPrograms),
  antigravityAgentSetup({ programs: setupPrograms }),
  codexAgentSetup({ programs: setupPrograms }),
];
const updates: IUpdates = { current: () => updater };

export const ibisTools = toolsFor(mediatorFor('ibis'));

const eventLog = new JsonlEventLog(appLogger, ibisEventText);
const conversationPorts: ConversationPorts = {
  wording: agent.wording,
  transcript: fileTranscript,
  journal: new FileJournal(),
  events: eventLog,
  keys: episodeKeys,
  stopwatch: systemStopwatch,
  logger: appLogger,
};

const ibis = new IbisSessions(
  ibisTools,
  {
    push: (kidId, view) => screen.send('ibis', kidId, view),
    openPage: (kidId, page, focus, target) => screen.send('ibis-page', kidId, page, focus, target),
    recheckAgent: recheckAgents,
  },
  conversationPorts,
  agent,
  (kidId, events) => mediatorFor('app').send(HandOverIbisEventsCommand, { kidId, events }),
);

const agentWork = new AgentWork({ agent, logger: appLogger, tools: ibis });

const worker = new JobWorker({
  mediator: mediatorFor('app'),
  work: agentWork,
  kids: fileKidStore,
  logger: appLogger,
});
export const jobWorker = (): JobWorker => worker;

function build(): { mediator: Mediator; actors: AsyncActorContext } {
  const actors = new AsyncActorContext(parentsLock);
  const goals = new JsonGoalRepository();
  const topics = new JsonTopicRepository();
  const content = new JsonContentRepository();
  const subjects = new JsonSubjectRepository();
  const jobs = new JsonJobRepository(subjects);
  const materials = new JsonMaterialRepository(jobs);
  const sessions = new JsonSessionRepository();
  const learning = new JsonLearningStateRepository();
  const methods = new MethodToolbox([new FlashcardBox(daysBetween)]);
  const days = new JsonDayTimesRepository();
  const progress = new JsonProgressRepository();
  const avatars = new JsonAvatarRepository();
  const missions = new JsonMissionRepository();
  const glossary = new JsonGlossaryRepository();
  const sourceNotes = new JsonSourceNotesRepository();
  const notes = new JsonNoteRepository();
  const records = new JsonLearningRecordRepository();
  const ratings = new JsonSelfRatingRepository();
  const worksheets = new JsonWorksheetRepository();
  const lessons = new JsonLessonRepository();
  const references = new JsonReferenceRepository();
  const deps: GoalDeps = {
    goals,
    topics,
    subjects,
    content,
    learning,
    methods,
    materials,
    jobs,
    lessons,
    planSettings: new PlanSettingsReader(days, progress, jsonSettings),
    days,
    clock: systemClock,
    ids: idGenerator,
    actor: actors,
  };
  const topicDeps: TopicDeps = {
    topics,
    goals,
    content,
    learning,
    methods,
    worksheets,
    practices: runningPractices,
    sessions,
    ratings,
    notes,
    records,
    materials,
    jobs,
    subjects,
    clock: systemClock,
    ids: idGenerator,
  };
  const practiceDeps: PracticeDeps = {
    practices: runningPractices,
    record: new PracticeRecord({ subjects, content, learning, sessions }),
    sessions,
    learning,
    methods,
    progress,
    goals,
    topics,
    subjects,
    ratings,
    records,
    notes,
    missions,
    materials,
    jobs,
    planSettings: deps.planSettings,
    clock: systemClock,
  };
  const materialFiles = new FileMaterialStore();
  const library = new JsonRepresentationLibrary();
  const jobDeps: JobDeps = {
    kids: fileKidStore,
    jobs,
    running: worker,
    content,
    worksheets,
    practices: runningPractices,
    subjects,
    topics,
    goals,
    materials,
    material: materialFiles,
    library,
    images,
    profiles: progress,
    sessions,
    learning,
    methods,
    notes,
    sources: sourceNotes,
    lessons,
    references,
    settings: jsonSettings,
    mode: appMode,
    clock: systemClock,
    ids: idGenerator,
  };
  const representationDeps: RepresentationDeps = {
    library,
    images,
    sessions: ibis,
    jobs,
    content,
    material: materialFiles,
    kids: fileKidStore,
    mode: appMode,
    actor: actors,
    clock: systemClock,
  };
  const sourceDeps: SourceDeps = {
    jobs,
    materials,
    subjects,
    topics,
    sources: sourceNotes,
    profiles: progress,
    settings: jsonSettings,
    mode: appMode,
    actor: actors,
    pages: screen,
    clock: systemClock,
    ids: idGenerator,
  };
  const access = accessContext(updates);
  const kidDeps: KidDeps = {
    kids: fileKidStore,
    profiles: progress,
    avatars,
    library,
    sessions,
    subjects,
    mode: appMode,
    ibis,
    work: agentWork,
    location: dataFolder,
    clock: systemClock,
    ids: idGenerator,
  };
  const settingsDeps: SettingsDeps = {
    settings: jsonSettings,
    password: parentsPassword,
    lock: parentsLock,
    location: dataFolder,
    app: screen,
    mode: appMode,
    kids: fileKidStore,
    jobs: worker,
    window: screen,
    ibis,
    access,
    updates,
    setup,
    agents: agentSetups,
    runnableAgents,
    logger: appLogger,
  };
  const materialDeps: MaterialDeps = {
    materials,
    material: materialFiles,
    library,
    mode: appMode,
    jobs,
    subjects,
    topics,
    content,
    lessons,
    references,
    worksheets,
    practices: runningPractices,
    goals,
    sessions,
    clock: systemClock,
    ids: idGenerator,
    actor: actors,
  };
  const subjectDeps: SubjectDeps = { subjects };
  const loggingDeps: LoggingDeps = {
    logger: appLogger,
    logs,
    app: screen,
    opener: screen,
    clock: systemClock,
    startup: startupTimeline,
    viewer: screen,
  };
  const feedbackDeps: FeedbackDeps = {
    desk: screen,
    captures: new MemoryFeedbackCaptures(),
    // Why not in the data folder: it may lie in iCloud, and a bug report must also work when that folder is missing.
    store: new FileFeedbackStore(path.join(configDir(), 'feedback')),
    logs,
    app: screen,
    setup,
    updates,
    window: screen,
    clock: systemClock,
    ids: idGenerator,
    logger: appLogger,
  };
  const worksheetFiles = new FileWorksheets(screen, materialFiles, pictures);
  const afterCommit = new AfterCommitQueue(appLogger);
  const worksheetDeps: WorksheetDeps = {
    worksheets,
    files: worksheetFiles,
    opener: screen,
    afterCommit,
    window: screen,
    subjects,
    topics,
    goals,
    progress,
    learning,
    methods,
    ratings,
    records,
    missions,
    notes,
    material: materialFiles,
    materials,
    sessions,
    content,
    jobs,
    planSettings: deps.planSettings,
    clock: systemClock,
    ids: idGenerator,
    actor: actors,
  };
  const workspaceDeps: WorkspaceDeps = {
    missions,
    glossary,
    sources: sourceNotes,
    notes,
    records,
    topics,
    methods,
    subjects,
    profiles: progress,
    materials,
    jobs,
    content,
    practices: runningPractices,
    clock: systemClock,
    ids: idGenerator,
  };
  const ibisDeps: IbisDeps = {
    ...practiceDeps,
    ibis,
    afterCommit,
    profiles: progress,
    planSettings: deps.planSettings,
    days,
    journal: new FileJournal(),
    ibisEvents: new FileIbisEvents(),
    sheets: worksheetDeps,
    logger: appLogger,
    workspace: workspaceDeps,
    lessons,
  };
  const sheetPrinter = new FileSheetPrinter(screen);
  const lessonDeps: LessonDeps = {
    lessons,
    references,
    practices: runningPractices,
    printer: sheetPrinter,
    opener: screen,
    afterCommit,
    jobs,
    topics,
    subjects,
    materials,
    sources: sourceNotes,
    notes,
    glossary,
    missions,
    goals,
    profiles: progress,
    content,
    sessions,
    ibis,
    actor: actors,
    logger: appLogger,
    clock: systemClock,
    ids: idGenerator,
  };
  const behaviors = standardBehaviors({
    logger: appLogger,
    stopwatch: systemStopwatch,
    actor: actors,
    folder: dataFolder,
    locks: new StorageLockManager(),
    // Why this order: after a crash nothing points to an unsaved file, a cut withdraw can run again, a practice leaves
    // its file only once its session and counts are saved, and Ibis hears of it last (docs/architecture.md, Repository).
    // The shared library goes first: its commit can refuse a change another kid made meanwhile, before any file is written.
    participants: [
      library,
      subjects,
      topics,
      goals,
      days,
      sessions,
      progress,
      avatars,
      learning,
      ratings,
      content,
      missions,
      glossary,
      sourceNotes,
      notes,
      records,
      lessons,
      references,
      materialFiles,
      worksheetFiles,
      sheetPrinter,
      materials,
      jobs,
      worksheets,
      runningPractices,
      afterCommit,
    ],
    events: eventLog,
    afterCommitSteps: afterCommit,
    eventHandlers: [
      new ContentFollowsTopicMerge(content, jobs),
      new GoalsFollowTopicMerge(goals),
      new StartQueuedJob(worker, screen),
      ...lessonEventHandlers(lessonDeps),
      new MakeExercisesFromHomework(materialDeps) as IDomainEventHandler,
      new RecordFollowsMissionChange(records),
    ],
    access,
    conversations: ibis,
  });
  const mediator = createMediator(
    [
      register(AddAppointmentCommand, new AddAppointmentCommandHandler(deps)),
      register(AddGoalCommand, new AddGoalCommandHandler(deps)),
      register(DeleteAppointmentCommand, new DeleteAppointmentCommandHandler(deps)),
      register(PlanGoalCommand, new PlanGoalCommandHandler(deps)),
      register(RemoveGoalCommand, new RemoveGoalCommandHandler(deps)),
      register(SetDayTimesCommand, new SetDayTimesCommandHandler(deps)),
      register(SyncAppointmentsCommand, new SyncAppointmentsCommandHandler(deps)),
      register(UpdateGoalCommand, new UpdateGoalCommandHandler(deps)),
      register(ResolveScopeQuery, new ResolveScopeQueryHandler(deps)),
      register(UpdatePlanStepCommand, new UpdatePlanStepCommandHandler(deps)),
      register(GetPlanQuery, new GetPlanQueryHandler(deps)),
      register(GetGoalReadinessQuery, new GetGoalReadinessQueryHandler(practiceDeps)),
      register(GetTodayQuery, new GetTodayQueryHandler(deps)),
      register(GetPlanViewQuery, new GetPlanViewQueryHandler({ ...deps, profiles: progress, settings: jsonSettings })),
      register(AddTopicCommand, new AddTopicCommandHandler(topicDeps)),
      register(MergeTopicsCommand, new MergeTopicsCommandHandler(topicDeps)),
      register(MoveMaterialCommand, new MoveMaterialCommandHandler(topicDeps)),
      register(RenameTopicCommand, new RenameTopicCommandHandler(topicDeps)),
      register(SetTopicStatusCommand, new SetTopicStatusCommandHandler(topicDeps)),
      register(SetTopicMethodCommand, new SetTopicMethodCommandHandler(topicDeps)),
      register(GetPracticeScopeQuery, new GetPracticeScopeQueryHandler(topicDeps)),
      register(GetTopicStatsQuery, new GetTopicStatsQueryHandler(topicDeps)),
      register(GetContentCountsQuery, new GetContentCountsQueryHandler(topicDeps)),
      register(GetTopicDetailsQuery, new GetTopicDetailsQueryHandler(topicDeps)),
      register(GetTopicsQuery, new GetTopicsQueryHandler(topicDeps)),
      register(GetPracticeScopesQuery, new GetPracticeScopesQueryHandler(topicDeps)),
      register(FinishPracticeCommand, new FinishPracticeCommandHandler(practiceDeps)),
      register(NextTaskCommand, new NextTaskCommandHandler(practiceDeps)),
      register(ListenCommand, new ListenCommandHandler(practiceDeps)),
      register(StartPracticeCommand, new StartPracticeCommandHandler(practiceDeps)),
      register(SubmitAnswerCommand, new SubmitAnswerCommandHandler(practiceDeps)),
      register(ApproveJobCommand, new ApproveJobCommandHandler(jobDeps)),
      register(DecideJobCommand, new DecideJobCommandHandler(jobDeps)),
      register(StartJobRunCommand, new StartJobRunCommandHandler(jobDeps)),
      register(RecordJobResultCommand, new RecordJobResultCommandHandler(jobDeps)),
      register(FailJobCommand, new FailJobCommandHandler(jobDeps)),
      register(CancelJobCommand, new CancelJobCommandHandler(jobDeps)),
      register(GetJobTimingsQuery, new GetJobTimingsQueryHandler(jobDeps)),
      register(RecordJobProgressCommand, new RecordJobProgressCommandHandler(jobDeps)),
      register(FinishCheckJobCommand, new FinishCheckJobCommandHandler(jobDeps)),
      register(RetryJobCommand, new RetryJobCommandHandler(jobDeps)),
      register(RecordHomeworkReadingCommand, new RecordHomeworkReadingCommandHandler(jobDeps)),
      register(GetMaterialPromptQuery, new GetMaterialPromptQueryHandler(jobDeps)),
      register(GetExercisesPromptQuery, new GetExercisesPromptQueryHandler(jobDeps)),
      register(ListOpenJobsQuery, new ListOpenJobsQueryHandler(jobDeps)),
      register(AddKidCommand, new AddKidCommandHandler(kidDeps)),
      register(DrawAvatarCommand, new DrawAvatarCommandHandler(kidDeps)),
      register(CancelAvatarDrawingCommand, new CancelAvatarDrawingCommandHandler(kidDeps)),
      register(RemoveKidCommand, new RemoveKidCommandHandler(kidDeps)),
      register(KeepAvatarCommand, new KeepAvatarCommandHandler(kidDeps)),
      register(RemoveAvatarCommand, new RemoveAvatarCommandHandler(kidDeps)),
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
      register(OpenVoiceSettingsCommand, new OpenVoiceSettingsCommandHandler(settingsDeps)),
      register(PickFolderCommand, new PickFolderCommandHandler(settingsDeps)),
      register(RetryFolderCommand, new RetryFolderCommandHandler(settingsDeps)),
      register(SetModeCommand, new SetModeCommandHandler(settingsDeps)),
      register(SetAgentsCommand, new SetAgentsCommandHandler(settingsDeps)),
      register(GetAgentsQuery, new GetAgentsQueryHandler(settingsDeps)),
      register(SetThemeCommand, new SetThemeCommandHandler(settingsDeps)),
      register(SetWeekStartCommand, new SetWeekStartCommandHandler(settingsDeps)),
      register(SetSourceSearchCommand, new SetSourceSearchCommandHandler(settingsDeps)),
      register(SetLessonApprovalCommand, new SetLessonApprovalCommandHandler(settingsDeps)),
      register(SetRewardsCommand, new SetRewardsCommandHandler(settingsDeps)),
      register(SetPracticeAmountsCommand, new SetPracticeAmountsCommandHandler(settingsDeps)),
      register(UseDefaultFolderCommand, new UseDefaultFolderCommandHandler(settingsDeps)),
      register(GetSettingsQuery, new GetSettingsQueryHandler(settingsDeps)),
      register(CheckForUpdatesCommand, new CheckForUpdatesCommandHandler(settingsDeps)),
      register(InstallUpdateCommand, new InstallUpdateCommandHandler(settingsDeps)),
      register(SetAutoUpdatesCommand, new SetAutoUpdatesCommandHandler(settingsDeps)),
      register(SetUpdateChannelCommand, new SetUpdateChannelCommandHandler(settingsDeps)),
      register(GetUpdatesQuery, new GetUpdatesQueryHandler(settingsDeps)),
      register(RunSetupStepCommand, new RunSetupStepCommandHandler(settingsDeps)),
      register(ReportRendererErrorCommand, new ReportRendererErrorCommandHandler(loggingDeps)),
      register(OpenLogCommand, new OpenLogCommandHandler(loggingDeps)),
      register(SaveLogCommand, new SaveLogCommandHandler(loggingDeps)),
      register(MarkStartupCommand, new MarkStartupCommandHandler(loggingDeps)),
      register(OpenLogViewerCommand, new OpenLogViewerCommandHandler(loggingDeps)),
      register(ReadLogQuery, new ReadLogQueryHandler(loggingDeps)),
      register(PrepareFeedbackCommand, new PrepareFeedbackCommandHandler(feedbackDeps)),
      register(SendFeedbackCommand, new SendFeedbackCommandHandler(feedbackDeps)),
      register(SubmitFeedbackCommand, new SubmitFeedbackCommandHandler(feedbackDeps)),
      register(DiscardFeedbackCommand, new DiscardFeedbackCommandHandler(feedbackDeps)),
      register(ShowFeedbackFilesCommand, new ShowFeedbackFilesCommandHandler(feedbackDeps)),
      register(CopyFeedbackCommand, new CopyFeedbackCommandHandler(feedbackDeps)),
      register(ListFeedbackDraftsQuery, new ListFeedbackDraftsQueryHandler(feedbackDeps)),
      register(GetFeedbackDraftQuery, new GetFeedbackDraftQueryHandler(feedbackDeps)),
      register(CheckSetupCommand, new CheckSetupCommandHandler(settingsDeps)),
      register(TestAgentCommand, new TestAgentCommandHandler(settingsDeps)),
      register(CheckAgentUsageCommand, new CheckAgentUsageCommandHandler(settingsDeps)),
      register(ChooseAgentCommand, new ChooseAgentCommandHandler(settingsDeps)),
      register(GetSetupQuery, new GetSetupQueryHandler(settingsDeps)),
      register(AddSubjectCommand, new AddSubjectCommandHandler(subjectDeps)),
      register(SetSubjectLanguagesCommand, new SetSubjectLanguagesCommandHandler(subjectDeps)),
      register(SetListeningCommand, new SetListeningCommandHandler(subjectDeps)),
      register(ChooseVoiceCommand, new ChooseVoiceCommandHandler(subjectDeps)),
      register(AddMaterialTextCommand, new AddMaterialTextCommandHandler(materialDeps)),
      register(CorrectMaterialCommand, new CorrectMaterialCommandHandler(materialDeps)),
      register(MakeExercisesCommand, new MakeExercisesCommandHandler(materialDeps)),
      register(UploadHomeworkCommand, new UploadHomeworkCommandHandler(materialDeps)),
      register(GetPhotoReadingQuery, new GetPhotoReadingQueryHandler(materialDeps)),
      register(UploadMaterialCommand, new UploadMaterialCommandHandler(materialDeps)),
      register(WithdrawMaterialCommand, new WithdrawMaterialCommandHandler(materialDeps)),
      register(RemoveMaterialFileCommand, new RemoveMaterialFileCommandHandler(materialDeps)),
      register(ReplaceMaterialFileCommand, new ReplaceMaterialFileCommandHandler(materialDeps)),
      register(GetMaterialPreviewQuery, new GetMaterialPreviewQueryHandler(materialDeps)),
      register(GetMaterialOverviewQuery, new GetMaterialOverviewQueryHandler(materialDeps)),
      register(ListInboxQuery, new ListInboxQueryHandler(materialDeps)),
      register(ReportRepresentationMismatchCommand, new ReportRepresentationMismatchCommandHandler(materialDeps)),
      register(GetRevisionPromptQuery, new GetRevisionPromptQueryHandler(jobDeps)),
      register(FindRepresentationsQuery, new FindRepresentationsQueryHandler(representationDeps)),
      register(DrawRepresentationQuery, new DrawRepresentationQueryHandler(representationDeps)),
      register(RunSkillScriptQuery, new RunSkillScriptQueryHandler({ scripts: skillScripts })),
      register(GetRepresentationStatsQuery, new GetRepresentationStatsQueryHandler(representationDeps)),
      register(GetTaskOriginalQuery, new GetTaskOriginalQueryHandler(representationDeps)),
      register(ListMaterialQuery, new ListMaterialQueryHandler(materialDeps)),
      register(ClarifyWorksheetItemCommand, new ClarifyWorksheetItemCommandHandler(worksheetDeps)),
      register(ComposeWorksheetCommand, new ComposeWorksheetCommandHandler(worksheetDeps)),
      register(CreateWorksheetCommand, new CreateWorksheetCommandHandler(worksheetDeps)),
      register(FailWorksheetCheckCommand, new FailWorksheetCheckCommandHandler(worksheetDeps)),
      register(RecordWorksheetCheckCommand, new RecordWorksheetCheckCommandHandler(worksheetDeps)),
      register(RecordSheetDiagnosisCommand, new RecordSheetDiagnosisCommandHandler(worksheetDeps)),
      register(OpenWorksheetCommand, new OpenWorksheetCommandHandler(worksheetDeps)),
      register(ReturnWorksheetCommand, new ReturnWorksheetCommandHandler(worksheetDeps)),
      register(AddWorksheetPhotosCommand, new AddWorksheetPhotosCommandHandler(worksheetDeps)),
      register(RemoveWorksheetCommand, new RemoveWorksheetCommandHandler(worksheetDeps)),
      register(CorrectWorksheetReadingCommand, new CorrectWorksheetReadingCommandHandler(worksheetDeps)),
      register(GiveSheetFeedbackCommand, new GiveSheetFeedbackCommandHandler(worksheetDeps)),
      register(ChangeSheetFeedbackCommand, new ChangeSheetFeedbackCommandHandler(worksheetDeps)),
      register(RemoveSheetFeedbackCommand, new RemoveSheetFeedbackCommandHandler(worksheetDeps)),
      register(ListSheetFeedbackQuery, new ListSheetFeedbackQueryHandler(worksheetDeps)),
      register(GetWorksheetResultQuery, new GetWorksheetResultQueryHandler(worksheetDeps)),
      register(ListWorksheetsQuery, new ListWorksheetsQueryHandler(worksheetDeps)),
      register(GetWorksheetCheckPromptQuery, new GetWorksheetCheckPromptQueryHandler(worksheetDeps)),
      register(GetSheetDiagnosisPromptQuery, new GetSheetDiagnosisPromptQueryHandler(worksheetDeps)),
      ...ibisHandlers(ibisDeps),
      ...workspaceHandlers(workspaceDeps, practiceDeps),
      ...sourceHandlers(sourceDeps),
      ...lessonHandlers(lessonDeps),
    ],
    behaviors,
  );
  return { mediator, actors };
}

let built: ReturnType<typeof build> | null = null;
const kidGate = new KidGate(appLogger);
const kidIdOf = (input: unknown) => (input && typeof input === 'object' ? (input as { kidId?: unknown }).kidId : null);

export function mediatorFor(actor: Actor): Mediator {
  return {
    async send(type, input) {
      // Why: the window opens before a crashed practice is saved; the kid's and Ibis' requests wait for that kid.
      if (actor !== 'app') await kidGate.ready(kidIdOf(input));
      // Why: built on first use, so importing this file runs nothing.
      built ??= build();
      const { mediator, actors } = built;
      return actors.run(actor, () => mediator.send(type, input));
    },
  };
}

export function registerChannels(handle: Parameters<typeof viaMediator>[0]): void {
  const register: Register = viaMediator(handle);
  const kid = mediatorFor('kid');
  registerKidChannels(register, kid, (kidId) => logs.rememberKids([kidId]));
  registerSettingsChannels(register, kid);
  registerLogChannels(register, kid);
  registerFeedbackChannels(register, kid);
  registerMaterialChannels(register, kid);
  registerWorksheetChannels(register, kid);
  registerIbisChannels(register, kid);
  registerGoalChannels(register, kid);
  registerTopicChannels(register, kid);
  registerPracticeChannels(register, kid);
  registerJobChannels(register, kid, () => screen.news('inbox'));
  registerWorkspaceChannels(register, kid);
  registerLessonChannels(register, kid, () => screen.news('inbox'));
}

// Why: Python (about 110 MB) belongs to this computer, so backups or a move of the data folder must not copy it.
const PYTHON_VENV = path.join(configDir(), 'python');

export type LogPlug = { logger: ILogger; files: ILogFiles; rememberKids(ids: string[]): void };

const NO_LOG: LogPlug = {
  logger: appLogger,
  files: {
    folder: () => '',
    exportTo: async () => {},
    excerpt: async () => '',
    records: async () => [],
    excerptOf: async () => '',
  },
  rememberKids() {},
};
let logPlug: LogPlug = NO_LOG;
const logs = {
  folder: () => logPlug.files.folder(),
  exportTo: (file: string) => logPlug.files.exportTo(file),
  excerpt: (now: Date) => logPlug.files.excerpt(now),
  records: () => logPlug.files.records(),
  excerptOf: (keys: string[], now: Date) => logPlug.files.excerptOf(keys, now),
  rememberKids: (ids: string[]) => logPlug.rememberKids(ids),
};

export type Plugs = {
  shell: Shell;
  images?: IFigureImages;
  pictures?: IPictureScaler;
  log?: LogPlug;
  toolsEngine: ToolsEngine;
  updateEngine: () => { engine: UpdateEngine; available: boolean };
};

let startUpdates = (): void => {};

export function plugInAgent(next: IAgent): void {
  pluggedAgent = next;
}

export function plugInImages(images: IFigureImages): void {
  figureImages = images;
}

export function plugIn(plugs: Plugs): void {
  shell = plugs.shell;
  if (plugs.images) plugInImages(plugs.images);
  if (plugs.pictures) pictureScaler = plugs.pictures;
  if (plugs.log) {
    appLogger.use(plugs.log.logger);
    logPlug = plugs.log;
  }
  pluggedPrograms = plugs.toolsEngine;
  const t = createTools({
    engine: plugs.toolsEngine,
    push: (view) => screen.send('tools', view),
    python: { venv: PYTHON_VENV, requirements: requirementFiles },
    setups: agentSetups,
    adapters: agentAdapters,
    order: () => jsonSettings.agents(),
    limits: agentLimits,
  });
  tools = t;
  let readyAgent: string | null = null;
  t.onChange(({ agents, active }) => {
    const agent = agents.find((a) => a.id === active);
    if (agent?.state === 'checking') return;
    const ready = agent?.state === 'ready' && agent.limit?.level !== 'exhausted' ? active : null;
    if (ready && ready !== readyAgent) ibis.agentReady();
    readyAgent = ready;
  });
  startUpdates = () => {
    const { engine, available } = plugs.updateEngine();
    updater = createUpdater({
      engine,
      available,
      appVersion: screen.version(),
      onChange: (view) => screen.send('update', view),
      // Why: while the old data folder is being copied nothing may be saved; lastCheck can wait.
      canSave: () => !dataFolder.moving,
      // Why: a running practice is saved by every step, so the next start saves it (FinishPractice, recovered).
      beforeInstall: () => ibis.stopAll(),
    });
    updater.start().catch((err) => appLogger.error('updates', 'updater.notStarted', {}, err));
  };
}

export function stopIbis(): void {
  ibis.stopAll();
}

const warnFailure = (area: LogArea, event: string) => (e: unknown) => {
  appLogger.warn(area, event, {}, e);
};

const startup = new Startup({
  app: mediatorFor('app'),
  kidGate,
  jobs: worker,
  window: screen,
  jobNotice,
  timeline: startupTimeline,
  logger: appLogger,
  housekeeping: {
    dataFolderMissing: () => dataFolder.missing,
    kidFolderNames: () => kidFolderNames([HOME, LEGACY_HOME]),
    rememberKids: (ids) => logs.rememberKids(ids),
    migrate: () =>
      migrate({ home: HOME, legacyHome: LEGACY_HOME, appVersion: screen.version(), migrations: MIGRATIONS }),
    makeHome: () => fs.mkdir(HOME, { recursive: true }),
    loadSettings,
    applyTheme: () => screen.applyTheme(theme()),
    installSkills: (root) =>
      installSkillStore(root, HOME, process.platform === 'win32' ? null : PYTHON_VENV, screen.version()),
    listKids: () => fileKidStore.list().then((kids) => kids.map((kid) => kid.id)),
    removeLeftoverTemp,
    toJournal: (kidId) => toJournal(conversationPorts, kidId),
    setPathReady,
    checkAgents: async () => tools?.check(),
    startUpdates: () => startUpdates(),
  },
});

export function startApp(root: string, pathReady: Promise<unknown> = Promise.resolve()): Promise<void> {
  return startup.run(root, pathReady);
}

export function stopApp(): void {
  updater?.stop();
  tools?.stop();
  ibis.stopAll();
}
