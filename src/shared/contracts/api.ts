// api.ts – Everything the window may ask the main process (window.ibis, see src/preload/index.ts), and how a failure comes back.
import type { Appointment, AppointmentType, Goal, PlanStep } from '../views/goals.ts';
import type { IbisView } from '../views/ibis.ts';
import type { Profile, Session, Subject } from '../views/kids.ts';
import type { Job, MaterialEntry, MaterialTree } from '../views/material.ts';
import type { PracticeAnswerView, PracticeEndView, PracticeView } from '../views/practice.ts';
import type { SettingsView, UpdateView } from '../views/settings.ts';
import type { AvatarAnswer, ToolsView } from '../views/setup.ts';
import type { Topic, TopicStatus } from '../views/topics.ts';
import type { TopicStatsView } from '../views/topicStats.ts';
import type { WorksheetRecord } from '../views/worksheets.ts';
import type {
  IbisFormAnswer,
  KidChanges,
  MaterialChange,
  MaterialContext,
  NewKid,
  PracticeStart,
  TutorAction,
} from './inputs.ts';
import type { KidFileName, KidFiles } from './kidFiles.ts';
import type { AppMode, AppTheme, UpdateChannel, WeekStart } from './settings.ts';

// When something goes wrong in the engine room, we get { error: "…" } back instead of the result.
export type Failed = { error: string };

export type Maybe<T> = T | Failed;

export const failed = (x: unknown): x is Failed =>
  typeof x === 'object' && x !== null && 'error' in x && Object.keys(x).length === 1;

// Everything the user interface may ask the engine room (see src/preload/index.ts).
export type IbisApi = {
  listKids: () => Promise<Profile[]>;
  createKid: (kid: NewKid) => Promise<Maybe<Profile>>;
  updateKid: (id: string, changes: KidChanges) => Promise<Maybe<Profile>>;
  read: <N extends KidFileName>(id: string, name: N, fallback: KidFiles[N]) => Promise<KidFiles[N]>;
  addSubject: (id: string, subject: { name: string; book: string; color: string }) => Promise<Maybe<Subject>>;
  recentSessions: (id: string) => Promise<Session[]>;
  deleteKid: (id: string) => Promise<Maybe<true>>;
  settings: () => Promise<SettingsView>;
  setMode: (mode: AppMode) => Promise<Maybe<SettingsView>>;
  setModel: (model: string) => Promise<Maybe<SettingsView>>;
  setTheme: (theme: AppTheme) => Promise<Maybe<SettingsView>>;
  setWeekStart: (day: WeekStart) => Promise<Maybe<SettingsView>>;
  pickDataFolder: () => Promise<Maybe<{ path: string; ibisData: boolean } | null>>;
  moveDataFolder: (folder: string, mode: 'copy' | 'use') => Promise<Maybe<true>>;
  retryDataFolder: () => Promise<Maybe<true>>;
  useDefaultDataFolder: (parentsPassword?: string) => Promise<Maybe<true>>;
  updates: () => Promise<Maybe<UpdateView | null>>;
  checkUpdates: () => Promise<Maybe<UpdateView>>;
  setAutoUpdate: (on: boolean) => Promise<Maybe<UpdateView>>;
  setUpdateChannel: (channel: UpdateChannel) => Promise<Maybe<UpdateView>>;
  installUpdate: () => Promise<Maybe<true>>;
  onUpdate: (fn: (view: UpdateView) => void) => () => void;
  tools: () => Promise<Maybe<ToolsView>>;
  checkTools: () => Promise<Maybe<ToolsView>>;
  installClaude: () => Promise<Maybe<ToolsView>>;
  loginClaude: () => Promise<Maybe<ToolsView>>;
  sendLoginCode: (code: string) => Promise<Maybe<ToolsView>>;
  openLoginPage: () => Promise<Maybe<true>>;
  cancelTools: () => Promise<Maybe<ToolsView>>;
  toolsInTerminal: (kind: 'install' | 'login') => Promise<Maybe<ToolsView>>;
  installPython: () => Promise<Maybe<ToolsView>>; // the packages of the skills, into the app's own Python folder
  installXcodeTools: () => Promise<Maybe<ToolsView>>; // macOS: Apple's window for the command line tools (they bring Python)
  openPythonDownload: () => Promise<Maybe<true>>; // python.org
  onTools: (fn: (view: ToolsView) => void) => () => void;
  parentsOpen: () => Promise<boolean>;
  hasParentPassword: () => Promise<boolean>;
  setParentPassword: (password: string) => Promise<Maybe<true>>;
  parentLogin: (password: string) => Promise<boolean>;
  parentLogout: () => Promise<true>;
  drawAvatar: (description: string) => Promise<AvatarAnswer>;
  makeExercises: (id: string, subjectId: string, topicId: string) => Promise<Maybe<true>>;
  uploadMaterial: (
    id: string,
    files: { name: string; bytes: ArrayBuffer }[],
    context?: MaterialContext,
  ) => Promise<Maybe<true>>; // all files: one material
  addMaterialText: (id: string, text: string, context?: MaterialContext) => Promise<Maybe<true>>;
  correctMaterial: (id: string, materialId: string, change: MaterialChange) => Promise<Maybe<MaterialEntry>>;
  materialList: (id: string) => Promise<MaterialEntry[]>;
  materialOverview: (id: string) => Promise<Maybe<MaterialTree>>;
  withdrawMaterial: (id: string, materialId: string) => Promise<Maybe<true>>;
  inbox: (id: string) => Promise<Job[]>;
  decide: (
    id: string,
    jobId: string,
    approve: boolean,
    newSubject?: { name: string; color: string },
  ) => Promise<Maybe<true>>;
  retryJob: (id: string, jobId: string) => Promise<Maybe<true>>;
  createWorksheet: (
    id: string,
    input: { stepId?: string; subjectId?: string; goalId?: string; topicId?: string; wholeSubject?: boolean },
  ) => Promise<Maybe<WorksheetRecord>>;
  listWorksheets: (id: string) => Promise<WorksheetRecord[]>;
  openWorksheet: (id: string, sheetId: string) => Promise<Maybe<true>>;
  returnWorksheet: (id: string, sheetId: string, file: { name: string; bytes: ArrayBuffer }) => Promise<Maybe<true>>;
  onNews: (listener: (what: string) => void) => () => void;
  addGoal: (
    id: string,
    goal: {
      title: string;
      subject: string;
      kind: 'exam' | 'topic';
      date?: string;
      topics?: string[];
      topicIds?: string[];
      newTopics?: string[];
    },
  ) => Promise<Maybe<{ goal: Goal; steps: PlanStep[] }>>;
  updateGoal: (
    id: string,
    goalId: string,
    change: {
      title?: string;
      date?: string;
      topics?: string[];
      topicIds?: string[];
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
  // A practice alone (Practice page): the engine room runs it, the page shows its screen (views/practice.ts).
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
  aloneFinish: (id: string) => Promise<Maybe<PracticeEndView | null>>;
  addTopic: (id: string, subjectId: string, name: string) => Promise<Maybe<Topic>>;
  updateTopic: (id: string, topicId: string, change: { name?: string; status?: TopicStatus }) => Promise<Maybe<Topic>>;
  mergeTopic: (id: string, topicId: string, intoId: string) => Promise<Maybe<true>>;
  moveMaterial: (id: string, materialId: string, topicId: string) => Promise<Maybe<true>>;
  topicStats: (id: string) => Promise<Maybe<TopicStatsView>>;
  practiceAct: (id: string, action: TutorAction) => Promise<Maybe<true>>;
  ibisForm: (id: string, answer: IbisFormAnswer) => Promise<Maybe<true>>;
  onIbis: (listener: (kidId: string, view: IbisView) => void) => () => void;
  onIbisPage: (listener: (kidId: string, page: string, focus?: string) => void) => () => void;
};
