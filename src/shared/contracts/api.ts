import type { ContentCountsView } from '../views/contentCounts.ts';
import type {
  FeedbackDraftItem,
  FeedbackDraftView,
  FeedbackInput,
  FeedbackPreview,
  SentFeedback,
} from '../views/feedback.ts';
import type { Appointment, AppointmentType, Goal, GoalScopeInput, PlanStep } from '../views/goals.ts';
import type { IbisView } from '../views/ibis.ts';
import type { NewOwnAvatar, OwnAvatar, Profile, RecentSessionsView, Subject } from '../views/kids.ts';
import type { HeardText } from '../views/languages.ts';
import type {
  GlossaryPageView,
  LessonApproval,
  LessonFeedback,
  LessonListItem,
  LessonView,
  ReferenceList,
  ReferenceView,
} from '../views/lessons.ts';
import type { LogPage, LogPageRequest } from '../views/log.ts';
import type { InboxJob, JobEndNoteView, JobTimingReport, MaterialEntry, MaterialTree } from '../views/material.ts';
import type { PlanView, ReadinessView } from '../views/plan.ts';
import type { PracticeAnswerView, PracticeEndView, PracticeView } from '../views/practice.ts';
import type { PracticeScopesView } from '../views/practiceScopes.ts';
import type { RepresentationStats } from '../views/representations.ts';
import type { AgentChange, AgentView, PracticeAmountsChange, SettingsView, UpdateView } from '../views/settings.ts';
import type { AgentJobKind, AgentTestResult, AgentUsage, AvatarAnswer, ToolsView } from '../views/setup.ts';
import type { Topic, TopicStatus, TopicsView } from '../views/topics.ts';
import type { TopicDetailsView, TopicStatsView } from '../views/topicStats.ts';
import type {
  SheetFeedbackGivenView,
  SheetFeedbackView,
  WorksheetListItem,
  WorksheetRecord,
  WorksheetResultView,
} from '../views/worksheets.ts';
import type {
  Contact,
  ContactRole,
  GlossaryTerm,
  LearningRecord,
  Mission,
  MissionParts,
  Note,
  ReportedGap,
  SheetFeedbackReason,
  SubjectPageView,
  SubjectWorkspace,
} from '../views/workspace.ts';
import type {
  IbisFormAnswer,
  IbisPageTarget,
  KidChanges,
  MaterialChange,
  MaterialContext,
  NewKid,
  PracticeStart,
  RendererErrorReport,
  TutorAction,
} from './inputs.ts';
import type { KidFileName, KidFiles } from './kidFiles.ts';
import type { AppMode, AppTheme, UpdateChannel, WeekStart } from './settings.ts';

export type MenuAction = 'settings' | 'feedback:bug' | 'feedback:idea' | 'log:view' | 'log:reveal' | 'log:save';

export type Failed = { error: string };

export type Maybe<T> = T | Failed;

export const failed = (x: unknown): x is Failed =>
  typeof x === 'object' && x !== null && 'error' in x && Object.keys(x).length === 1;

export type IbisApi = {
  listKids: () => Promise<Profile[]>;
  createKid: (kid: NewKid) => Promise<Maybe<Profile>>;
  updateKid: (id: string, changes: KidChanges) => Promise<Maybe<Profile>>;
  keepAvatar: (id: string, avatar: NewOwnAvatar) => Promise<Maybe<OwnAvatar[]>>;
  removeAvatar: (id: string, avatarId: string) => Promise<Maybe<OwnAvatar[]>>;
  read: <N extends KidFileName>(id: string, name: N, fallback: KidFiles[N]) => Promise<KidFiles[N]>;
  addSubject: (id: string, subject: { name: string; book: string; color: string }) => Promise<Maybe<Subject>>;
  setSubjectLanguages: (id: string, subjectId: string, tags: string[]) => Promise<Maybe<Subject>>;
  setListening: (id: string, subjectId: string, on: boolean) => Promise<Maybe<Subject>>;
  chooseVoice: (id: string, subjectId: string, choice: { tag: string; voice?: string }) => Promise<Maybe<Subject>>;
  recentSessions: (id: string) => Promise<Maybe<RecentSessionsView>>;
  deleteKid: (id: string) => Promise<Maybe<true>>;
  settings: () => Promise<SettingsView>;
  setMode: (mode: AppMode) => Promise<Maybe<SettingsView>>;
  agents: () => Promise<Maybe<AgentView[]>>;
  setAgents: (agents: AgentChange[]) => Promise<Maybe<AgentView[]>>;
  setTheme: (theme: AppTheme) => Promise<Maybe<SettingsView>>;
  setWeekStart: (day: WeekStart) => Promise<Maybe<SettingsView>>;
  setSourceSearch: (on: boolean) => Promise<Maybe<SettingsView>>;
  setLessonApproval: (approval: LessonApproval) => Promise<Maybe<SettingsView>>;
  setRewards: (on: boolean) => Promise<Maybe<SettingsView>>;
  setPracticeAmounts: (amounts: PracticeAmountsChange) => Promise<Maybe<SettingsView>>;
  openVoiceSettings: () => Promise<Maybe<{ opened: boolean }>>;
  pickDataFolder: () => Promise<Maybe<{ path: string; ibisData: boolean } | null>>;
  moveDataFolder: (folder: string, mode: 'copy' | 'use') => Promise<Maybe<true>>;
  retryDataFolder: () => Promise<Maybe<true>>;
  useDefaultDataFolder: (parentsPassword?: string) => Promise<Maybe<true>>;
  updates: () => Promise<Maybe<UpdateView | null>>;
  checkUpdates: () => Promise<Maybe<UpdateView>>;
  setAutoUpdate: (on: boolean) => Promise<Maybe<UpdateView>>;
  setUpdateChannel: (channel: UpdateChannel) => Promise<Maybe<UpdateView>>;
  installUpdate: () => Promise<Maybe<true>>;
  reportError: (report: RendererErrorReport) => Promise<unknown>;
  openLog: () => Promise<Maybe<void>>;
  saveLog: () => Promise<Maybe<{ saved: boolean }>>;
  markStartup: (mark: 'firstPaint' | 'dataLoaded') => Promise<unknown>;
  readLog: (request: LogPageRequest) => Promise<Maybe<LogPage>>;
  openLogViewer: () => Promise<Maybe<void>>;
  prepareFeedback: (page: string, logKeys?: string[]) => Promise<Maybe<FeedbackPreview>>;
  sendFeedback: (input: FeedbackInput) => Promise<Maybe<SentFeedback>>;
  submitFeedback: (input: FeedbackInput & { captureId: string }) => Promise<Maybe<{ feedbackId: string }>>;
  feedbackDrafts: () => Promise<Maybe<FeedbackDraftItem[]>>;
  feedbackDraft: (feedbackId: string) => Promise<Maybe<FeedbackDraftView>>;
  discardFeedback: (feedbackId: string) => Promise<Maybe<void>>;
  showFeedbackFiles: (feedbackId: string) => Promise<Maybe<void>>;
  copyFeedback: (feedbackId: string, what: 'text' | 'image') => Promise<Maybe<void>>;
  onMenu: (fn: (action: MenuAction) => void) => () => void;
  onUpdate: (fn: (view: UpdateView) => void) => () => void;
  tools: () => Promise<Maybe<ToolsView>>;
  checkTools: () => Promise<Maybe<ToolsView>>;
  installAgent: (agentId: string) => Promise<Maybe<ToolsView>>;
  updateAgent: (agentId: string) => Promise<Maybe<ToolsView>>;
  chooseAgent: (agentId: string) => Promise<Maybe<ToolsView>>;
  agentUsage: (agentId: string) => Promise<Maybe<AgentUsage>>;
  loginAgent: (agentId: string, withCode?: boolean) => Promise<Maybe<ToolsView>>;
  sendLoginCode: (code: string) => Promise<Maybe<ToolsView>>;
  openLoginPage: () => Promise<Maybe<true>>;
  cancelTools: () => Promise<Maybe<ToolsView>>;
  testAgent: (agentId: string) => Promise<Maybe<AgentTestResult>>;
  toolsInTerminal: (agentId: string, kind: AgentJobKind) => Promise<Maybe<ToolsView>>;
  installPython: () => Promise<Maybe<ToolsView>>;
  installXcodeTools: () => Promise<Maybe<ToolsView>>;
  openPythonDownload: () => Promise<Maybe<true>>;
  onTools: (fn: (view: ToolsView) => void) => () => void;
  parentsOpen: () => Promise<boolean>;
  hasParentPassword: () => Promise<boolean>;
  setParentPassword: (password: string) => Promise<Maybe<true>>;
  parentLogin: (password: string) => Promise<boolean>;
  parentLogout: () => Promise<true>;
  drawAvatar: (description: string) => Promise<Maybe<AvatarAnswer>>;
  cancelAvatar: () => Promise<Maybe<true>>;
  makeExercises: (id: string, subjectId: string, topicId: string) => Promise<Maybe<true>>;
  uploadMaterial: (
    id: string,
    files: { name: string; bytes: ArrayBuffer }[],
    context?: MaterialContext,
  ) => Promise<Maybe<true>>;
  uploadHomework: (
    id: string,
    files: { name: string; bytes: ArrayBuffer }[],
    context: MaterialContext | undefined,
    ask: string,
  ) => Promise<Maybe<true>>;
  addMaterialText: (id: string, text: string, context?: MaterialContext) => Promise<Maybe<true>>;
  addMaterialLink: (id: string, url: string, context: MaterialContext) => Promise<Maybe<true>>;
  openFind: (id: string, jobId: string) => Promise<Maybe<true>>;
  correctMaterial: (id: string, materialId: string, change: MaterialChange) => Promise<Maybe<MaterialEntry>>;
  materialList: (id: string) => Promise<MaterialEntry[]>;
  materialOverview: (id: string) => Promise<Maybe<MaterialTree>>;
  withdrawMaterial: (id: string, materialId: string) => Promise<Maybe<true>>;
  inbox: (id: string) => Promise<InboxJob[]>;
  decide: (
    id: string,
    jobId: string,
    approve: boolean,
    newSubject?: { name: string; color: string },
    kidMayOpen?: boolean,
  ) => Promise<Maybe<true>>;
  retryJob: (id: string, jobId: string) => Promise<Maybe<true>>;
  cancelJob: (id: string, jobId: string) => Promise<Maybe<boolean>>;
  jobTimings: () => Promise<Maybe<JobTimingReport>>;
  removeMaterialFile: (id: string, materialId: string, file: string) => Promise<Maybe<true>>;
  replaceMaterialFile: (
    id: string,
    materialId: string,
    file: string,
    upload: { name: string; bytes: ArrayBuffer }[],
  ) => Promise<Maybe<true>>;
  materialPreview: (id: string, materialId: string, file: string) => Promise<Maybe<string | null>>;
  reportMismatch: (
    id: string,
    taskId: string,
    by: 'kid' | 'parents',
    photo?: { name: string; bytes: ArrayBuffer }[],
  ) => Promise<Maybe<true>>;
  taskOriginal: (id: string, taskId: string) => Promise<Maybe<string | null>>;
  representationStats: () => Promise<Maybe<RepresentationStats>>;
  onJobEnded: (listener: (note: JobEndNoteView) => void) => () => void;
  onJobOpen: (listener: (note: JobEndNoteView) => void) => () => void;
  createWorksheet: (
    id: string,
    input: { stepId?: string; subjectId?: string; goalId?: string; topicId?: string; wholeSubject?: boolean },
  ) => Promise<Maybe<WorksheetRecord>>;
  listWorksheets: (id: string) => Promise<WorksheetListItem[]>;
  openWorksheet: (
    id: string,
    sheetId: string,
    what?: { part?: 'sheet' | 'solutions' | 'scan'; page?: number },
  ) => Promise<Maybe<true>>;
  removeWorksheet: (id: string, sheetId: string) => Promise<Maybe<true>>;
  worksheetResult: (id: string, sheetId: string) => Promise<Maybe<WorksheetResultView>>;
  correctWorksheetReading: (
    id: string,
    sheetId: string,
    n: number,
    read: string,
  ) => Promise<Maybe<{ correct: boolean }>>;
  giveSheetFeedback: (
    id: string,
    sheetId: string,
    feedback: {
      n?: number;
      reason: SheetFeedbackReason;
      text: string;
      photo?: { name: string; bytes: ArrayBuffer }[];
    },
  ) => Promise<Maybe<SheetFeedbackGivenView>>;
  sheetFeedback: (id: string, subjectId: string, topicId?: string) => Promise<Maybe<SheetFeedbackView[]>>;
  changeSheetFeedback: (id: string, noteId: string, text: string) => Promise<Maybe<true>>;
  removeSheetFeedback: (id: string, noteId: string) => Promise<Maybe<true>>;
  listLessons: (id: string, topicId: string) => Promise<Maybe<LessonListItem[]>>;
  getLesson: (id: string, lessonId: string) => Promise<Maybe<LessonView>>;
  answerLesson: (id: string, lessonId: string, block: number, answer: string) => Promise<Maybe<LessonFeedback>>;
  finishLesson: (id: string, lessonId: string) => Promise<Maybe<boolean>>;
  withdrawLesson: (id: string, lessonId: string) => Promise<Maybe<boolean>>;
  noticeLesson: (id: string, jobId: string) => Promise<Maybe<boolean>>;
  listReferences: (id: string, subjectId: string) => Promise<Maybe<ReferenceList>>;
  getReference: (id: string, topicId: string, version?: number) => Promise<Maybe<ReferenceView>>;
  printReference: (id: string, topicId: string) => Promise<Maybe<true>>;
  withdrawReference: (id: string, referenceId: string) => Promise<Maybe<boolean>>;
  getGlossaryPage: (id: string, subjectId: string) => Promise<Maybe<GlossaryPageView>>;
  printGlossary: (id: string, subjectId: string) => Promise<Maybe<true>>;
  returnWorksheet: (id: string, sheetId: string, files: { name: string; bytes: ArrayBuffer }[]) => Promise<Maybe<true>>;
  addWorksheetPhotos: (
    id: string,
    sheetId: string,
    files: { name: string; bytes: ArrayBuffer }[],
  ) => Promise<Maybe<true>>;
  onNews: (listener: (what: string) => void) => () => void;
  addGoal: (
    id: string,
    goal: {
      title: string;
      subject: string;
      kind: 'exam' | 'topic';
      date?: string;
      aim?: string;
      scope?: GoalScopeInput;
      newTopics?: string[];
    },
  ) => Promise<Maybe<{ goal: Goal; steps: PlanStep[] }>>;
  updateGoal: (
    id: string,
    goalId: string,
    change: {
      title?: string;
      date?: string;
      aim?: string;
      scope?: GoalScopeInput;
      newTopics?: string[];
      subject?: string;
    },
  ) => Promise<Maybe<Goal>>;
  dropGoal: (id: string, goalId: string) => Promise<Maybe<void>>;
  updateStep: (
    id: string,
    stepId: string,
    change: { status?: PlanStep['status']; date?: string; medium?: 'paper' | 'screen' },
  ) => Promise<Maybe<PlanStep>>;
  addAppointment: (
    id: string,
    a: { type: AppointmentType; subject: string; title: string; date: string; minutes?: number },
  ) => Promise<Maybe<Appointment>>;
  deleteAppointment: (id: string, appointmentId: string) => Promise<Maybe<void>>;
  ibisOpen: (id: string, page: string) => Promise<Maybe<IbisView>>;
  ibisView: (id: string) => Promise<Maybe<IbisView>>;
  ibisSay: (id: string, text: string, page: string) => Promise<Maybe<true>>;
  ibisPage: (id: string, page: string) => Promise<Maybe<true>>;
  practiceStart: (id: string, input: PracticeStart) => Promise<Maybe<string>>;
  aloneStart: (
    id: string,
    input: {
      subjectId: string;
      mode: 'mixed' | 'flashcards';
      stepId?: string;
      goalId?: string;
      topicId?: string;
      wholeSubject?: boolean;
    },
  ) => Promise<Maybe<PracticeView | null>>;
  aloneAnswer: (id: string, text: string) => Promise<Maybe<PracticeAnswerView>>;
  aloneNext: (id: string) => Promise<Maybe<PracticeView>>;
  listen: (id: string, kind: 'alone' | 'ibis', shownId?: string) => Promise<Maybe<HeardText>>;
  aloneFinish: (id: string) => Promise<Maybe<PracticeEndView | null>>;
  addTopic: (id: string, subjectId: string, name: string) => Promise<Maybe<Topic>>;
  workspace: (id: string, subjectId: string) => Promise<Maybe<SubjectWorkspace>>;
  subjectPage: (id: string, subjectId: string) => Promise<Maybe<SubjectPageView>>;
  setMission: (id: string, subjectId: string, mission: MissionParts) => Promise<Maybe<Mission>>;
  correctTerm: (
    id: string,
    termId: string,
    change: { remove?: boolean; term?: string; definition?: string; avoid?: string[]; evidence?: string },
  ) => Promise<Maybe<GlossaryTerm | null>>;
  setSourcePurpose: (id: string, materialId: string, purpose: string) => Promise<Maybe<string>>;
  closeGap: (id: string, gapId: string) => Promise<Maybe<ReportedGap>>;
  saveContact: (
    id: string,
    contact: { contactId?: string; subjectId?: string; role: ContactRole; name: string; reach: string },
  ) => Promise<Maybe<Contact>>;
  removeContact: (id: string, contactId: string) => Promise<Maybe<true>>;
  saveNote: (id: string, note: { noteId?: string; subjectId?: string; text: string }) => Promise<Maybe<Note>>;
  removeNote: (id: string, noteId: string) => Promise<Maybe<true>>;
  correctRecord: (
    id: string,
    number: number,
    change: { title?: string; text?: string; evidence?: string; implications?: string },
  ) => Promise<Maybe<LearningRecord>>;
  renameTopic: (id: string, topicId: string, name: string) => Promise<Maybe<Topic>>;
  setTopicStatus: (id: string, topicId: string, status: TopicStatus) => Promise<Maybe<Topic>>;
  setTopicMethod: (id: string, topicId: string, method: string) => Promise<Maybe<Topic>>;
  mergeTopic: (id: string, topicId: string, intoId: string) => Promise<Maybe<true>>;
  moveMaterial: (id: string, materialId: string, topicId: string) => Promise<Maybe<true>>;
  topicStats: (id: string) => Promise<Maybe<TopicStatsView>>;
  contentCounts: (id: string) => Promise<Maybe<ContentCountsView>>;
  topicDetails: (id: string, topicId: string) => Promise<Maybe<TopicDetailsView>>;
  topics: (id: string) => Promise<Maybe<TopicsView>>;
  practiceScopes: (id: string) => Promise<Maybe<PracticeScopesView>>;
  planView: (id: string) => Promise<Maybe<PlanView>>;
  planReadiness: (id: string) => Promise<Maybe<Record<string, ReadinessView>>>;
  practiceAct: (id: string, action: TutorAction) => Promise<Maybe<true>>;
  ibisForm: (id: string, answer: IbisFormAnswer) => Promise<Maybe<true>>;
  onIbis: (listener: (kidId: string, view: IbisView) => void) => () => void;
  onIbisPage: (listener: (kidId: string, page: string, focus?: string, target?: IbisPageTarget) => void) => () => void;
};
