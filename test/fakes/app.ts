// app.ts – The use cases of kids, parents, settings and Ibis' requests wired through the real behaviors, against
// in-memory stand-ins: profiles, the data folder, the password, updates, setup and Ibis.
import type { IAccessContext } from '../../src/main/application/abstractions/IAccessContext.ts';
import type { IAppMode } from '../../src/main/application/abstractions/IAppMode.ts';
import type { IKidStore } from '../../src/main/application/abstractions/IKidStore.ts';
import { createMediator, register } from '../../src/main/application/behaviors/createMediator.ts';
import { standardBehaviors } from '../../src/main/application/behaviors/index.ts';
import { ShowTaskCommand, ShowTaskCommandHandler } from '../../src/main/application/ibis/commands/ShowTask.ts';
import { TalkSayCommand, TalkSayCommandHandler } from '../../src/main/application/ibis/commands/TalkSay.ts';
import type { IbisDeps } from '../../src/main/application/ibis/IbisDeps.ts';
import { AddKidCommand, AddKidCommandHandler } from '../../src/main/application/kids/commands/AddKid.ts';
import { RemoveKidCommand, RemoveKidCommandHandler } from '../../src/main/application/kids/commands/RemoveKid.ts';
import {
  UpdateProfileCommand,
  UpdateProfileCommandHandler,
} from '../../src/main/application/kids/commands/UpdateProfile.ts';
import type { KidDeps } from '../../src/main/application/kids/KidDeps.ts';
import { ListKidsQuery, ListKidsQueryHandler } from '../../src/main/application/kids/queries/ListKids.ts';
import {
  SetPasswordCommand,
  SetPasswordCommandHandler,
} from '../../src/main/application/parents/commands/SetPassword.ts';
import {
  MoveFolderCommand,
  MoveFolderCommandHandler,
} from '../../src/main/application/settings/commands/MoveFolder.ts';
import { SetModeCommand, SetModeCommandHandler } from '../../src/main/application/settings/commands/SetMode.ts';
import { SetModelCommand, SetModelCommandHandler } from '../../src/main/application/settings/commands/SetModel.ts';
import {
  SetWeekStartCommand,
  SetWeekStartCommandHandler,
} from '../../src/main/application/settings/commands/SetWeekStart.ts';
import { GetSettingsQuery, GetSettingsQueryHandler } from '../../src/main/application/settings/queries/GetSettings.ts';
import type { SettingsDeps } from '../../src/main/application/settings/SettingsDeps.ts';
import {
  RunSetupStepCommand,
  RunSetupStepCommandHandler,
} from '../../src/main/application/setup/commands/RunSetupStep.ts';
import {
  InstallUpdateCommand,
  InstallUpdateCommandHandler,
} from '../../src/main/application/updates/commands/InstallUpdate.ts';
import {
  ReturnWorksheetCommand,
  ReturnWorksheetCommandHandler,
} from '../../src/main/application/worksheets/commands/ReturnWorksheet.ts';
import type { WorksheetDeps } from '../../src/main/application/worksheets/WorksheetDeps.ts';
import { Worksheet } from '../../src/main/domain/worksheets/Worksheet.ts';
import type { Profile } from '../../src/shared/views/kids.ts';
import { FakeActor, FakeLocks, RecordingEventLog, TODAY } from './goals.ts';
import { InMemoryProfileRepository } from './kids.ts';

const profile = (id: string, over: Partial<Profile> = {}): Profile => ({
  id,
  nickname: 'Kim',
  avatar: '🦉',
  age: 11,
  grade: '5',
  goal: '',
  maxMinutes: 30,
  freeDays: [],
  stars: 0,
  streak: 0,
  lastDay: null,
  badges: [],
  created: TODAY,
  ...over,
});

export function appMediator() {
  const actor = new FakeActor();
  const events = new RecordingEventLog();
  const folder = { missing: false, moving: false, home: '/data', fixed: false };
  const profiles = new Map<string, Profile>([
    ['kim', profile('kim')],
    ['default', profile('default', { nickname: '' })],
  ]);
  const created: { profile: Profile; subjects: unknown[] }[] = [];
  const stopped: string[] = [];
  const kids: IKidStore = {
    list: async () => [...profiles.values()],
    exists: async (id) => profiles.has(id),
    create: async (p) => {
      created.push({ profile: p, subjects: [] });
      profiles.set(p.id, p);
    },
    remove: async (id) => {
      profiles.delete(id);
    },
    read: (async (id: string, _name: string, fallback: unknown) =>
      profiles.has(id) ? { ...profiles.get(id)! } : fallback) as IKidStore['read'],
    recentSessions: async () => [],
  };
  const profileRepo = new InMemoryProfileRepository(profiles);
  const mode = { adults: false, settingsMode: 'kids' as 'kids' | 'adults' | null };
  const appMode: IAppMode = {
    isAdults: () => mode.adults,
    isAdultProfile: (id) => mode.adults && id === 'default',
    hiddenFromList: (id) => id === 'default',
    adultProfileId: async () => 'default',
    knownAdultProfile: async () => 'default',
  };
  const state = {
    password: true,
    firstStart: false,
    busy: 0,
    updateReady: false,
    lockOpen: false,
    approved: 0,
    setupSteps: [] as string[],
    saved: {} as Record<string, unknown>,
  };
  const access: IAccessContext = {
    hasPassword: async () => state.password,
    isFirstStart: async () => state.firstStart,
    updateReady: () => state.updateReady,
  };
  const ibis = {
    host: async () => {
      throw new Error('no host here');
    },
    talk: (token: string, kidId: string) => {
      if (token !== 'tkim' || kidId !== 'kim') throw new Error('This conversation has ended.');
      return { say: (text: string) => 'said ' + text };
    },
    practice: (token: string, kidId: string) => {
      if (token !== 'pkim' || kidId !== 'kim') throw new Error('This conversation has ended.');
      return { showTask: async (ref: object) => ({ shown: ref }) };
    },
    stop: (id: string) => stopped.push(id),
    stopAll: () => stopped.push('*'),
    claudeReady: () => {},
  };
  const jobs = {
    busyJobs: () => state.busy,
    approveWaiting: async () => {
      state.approved++;
      return 0;
    },
  };
  const deps = {
    kids,
    profiles: profileRepo,
    mode: appMode,
    ibis,
    jobs,
    subjects: {
      create: async (id: string, subjects: unknown[]) => {
        const kid = created.find((c) => c.profile.id === id);
        if (kid) kid.subjects = subjects;
      },
    },
    location: {
      ...folder,
      setMoving: (m: boolean) => {
        folder.moving = m;
      },
      chosenLock: () => null,
      refreshLock: async () => {},
      forgetChosen: async () => {},
      checkTarget: async (f: string) => ({ path: f, ibisData: false }),
      change: async () => {},
      lockIn: async () => null,
      get missing() {
        return folder.missing;
      },
      get moving() {
        return folder.moving;
      },
      get fixed() {
        return folder.fixed;
      },
    },
    events,
    clock: { today: () => TODAY, now: () => TODAY + 'T10:00:00.000Z' },
    settings: {
      current: () => ({}),
      mode: () => mode.settingsMode,
      isAdults: () => mode.adults,
      model: () => 'sonnet',
      modelFixed: false,
      theme: () => 'system',
      weekStart: () => 1,
      save: async (c: Record<string, unknown>) => {
        Object.assign(state.saved, c);
        return c;
      },
      modeIn: async () => null,
    },
    password: {
      hasPassword: async () => state.password,
      set: async () => {
        state.password = true;
      },
      check: async () => true,
      fingerprint: async () => 'fp',
      matches: async () => true,
    },
    lock: {
      isOpen: () => state.lockOpen,
      unlock: () => {
        state.lockOpen = true;
      },
      lock: () => {
        state.lockOpen = false;
      },
    },
    app: { version: () => '1.0.0', applyTheme: () => {}, restart: () => {}, pickFolder: async () => null },
    window: { news: () => {} },
    access,
    updates: {
      current: () => ({
        view: () => ({}),
        checkNow: async () => ({}),
        setAuto: async () => ({}),
        setChannel: async () => ({}),
        install: async () => {
          state.setupSteps.push('installed');
        },
      }),
    },
    setup: {
      view: () => ({}),
      check: async () => ({}),
      install: () => {
        state.setupSteps.push('install');
        return {};
      },
      openPythonDownload: () => {
        state.setupSteps.push('pythonDownload');
      },
    },
    logger: { debug: () => {}, error: () => {} },
    actor,
    files: { open: () => {} },
    library: {},
  };
  // A sheet that waits to be given back, and the job that will check it.
  const sheets = {
    worksheets: {
      load: async (kidId: string, id: string) =>
        Worksheet.restore(kidId, {
          id,
          code: 'A2B',
          subject: 'fr',
          title: 'Blatt',
          test: false,
          tasks: [],
          created: TODAY,
          status: 'created',
        }),
    },
    files: { scanName: (id: string) => id + '-scan.jpg', saveScan: async () => {} },
    jobs: { nextId: () => 'job-9', add: () => {} },
    clock: deps.clock,
  } as unknown as WorksheetDeps;
  const k = deps as unknown as KidDeps,
    s = deps as unknown as SettingsDeps,
    i = deps as unknown as IbisDeps;
  const mediator = createMediator(
    [
      register(AddKidCommand, new AddKidCommandHandler(k)),
      register(RemoveKidCommand, new RemoveKidCommandHandler(k)),
      register(UpdateProfileCommand, new UpdateProfileCommandHandler(k)),
      register(ListKidsQuery, new ListKidsQueryHandler(k)),
      register(SetModeCommand, new SetModeCommandHandler(s)),
      register(SetModelCommand, new SetModelCommandHandler(s)),
      register(SetWeekStartCommand, new SetWeekStartCommandHandler(s)),
      register(MoveFolderCommand, new MoveFolderCommandHandler(s)),
      register(GetSettingsQuery, new GetSettingsQueryHandler(s)),
      register(SetPasswordCommand, new SetPasswordCommandHandler(s)),
      register(InstallUpdateCommand, new InstallUpdateCommandHandler(s)),
      register(RunSetupStepCommand, new RunSetupStepCommandHandler(s)),
      register(ReturnWorksheetCommand, new ReturnWorksheetCommandHandler(sheets)),
      register(TalkSayCommand, new TalkSayCommandHandler(i)),
      register(ShowTaskCommand, new ShowTaskCommandHandler(i)),
    ],
    standardBehaviors({
      logger: deps.logger,
      actor,
      folder: deps.location,
      locks: new FakeLocks(),
      participants: [profileRepo],
      events,
      access,
    }),
  );
  return { mediator, actor, events, profiles, created, stopped, state, mode, folder };
}

export const fired = (w: ReturnType<typeof appMediator>) => w.events.written.flatMap((x) => x.events);
