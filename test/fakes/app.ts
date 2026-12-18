import type { IAccessContext } from '../../src/main/application/abstractions/IAccessContext.ts';
import type { IAgentSetup } from '../../src/main/application/abstractions/IAgentSetup.ts';
import type { IAppMode } from '../../src/main/application/abstractions/IAppMode.ts';
import type { IKidStore } from '../../src/main/application/abstractions/IKidStore.ts';
import type { SettingsChange } from '../../src/main/application/abstractions/ISettings.ts';
import { createMediator, register } from '../../src/main/application/behaviors/createMediator.ts';
import { standardBehaviors } from '../../src/main/application/behaviors/index.ts';
import { AddKidCommand, AddKidCommandHandler } from '../../src/main/application/kids/commands/AddKid.ts';
import { KeepAvatarCommand, KeepAvatarCommandHandler } from '../../src/main/application/kids/commands/KeepAvatar.ts';
import {
  RemoveAvatarCommand,
  RemoveAvatarCommandHandler,
} from '../../src/main/application/kids/commands/RemoveAvatar.ts';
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
import { SetAgentsCommand, SetAgentsCommandHandler } from '../../src/main/application/settings/commands/SetAgents.ts';
import {
  SetLessonApprovalCommand,
  SetLessonApprovalCommandHandler,
} from '../../src/main/application/settings/commands/SetLessonApproval.ts';
import { SetModeCommand, SetModeCommandHandler } from '../../src/main/application/settings/commands/SetMode.ts';
import {
  SetPracticeAmountsCommand,
  SetPracticeAmountsCommandHandler,
} from '../../src/main/application/settings/commands/SetPracticeAmounts.ts';
import {
  SetRewardsCommand,
  SetRewardsCommandHandler,
} from '../../src/main/application/settings/commands/SetRewards.ts';
import {
  SetSourceSearchCommand,
  SetSourceSearchCommandHandler,
} from '../../src/main/application/settings/commands/SetSourceSearch.ts';
import {
  SetWeekStartCommand,
  SetWeekStartCommandHandler,
} from '../../src/main/application/settings/commands/SetWeekStart.ts';
import { GetAgentsQuery, GetAgentsQueryHandler } from '../../src/main/application/settings/queries/GetAgents.ts';
import { GetSettingsQuery, GetSettingsQueryHandler } from '../../src/main/application/settings/queries/GetSettings.ts';
import type { SettingsDeps } from '../../src/main/application/settings/SettingsDeps.ts';
import {
  CheckAgentUsageCommand,
  CheckAgentUsageCommandHandler,
} from '../../src/main/application/setup/commands/CheckAgentUsage.ts';
import {
  ChooseAgentCommand,
  ChooseAgentCommandHandler,
} from '../../src/main/application/setup/commands/ChooseAgent.ts';
import {
  RunSetupStepCommand,
  RunSetupStepCommandHandler,
} from '../../src/main/application/setup/commands/RunSetupStep.ts';
import { TestAgentCommand, TestAgentCommandHandler } from '../../src/main/application/setup/commands/TestAgent.ts';
import {
  InstallUpdateCommand,
  InstallUpdateCommandHandler,
} from '../../src/main/application/updates/commands/InstallUpdate.ts';
import {
  ReturnWorksheetCommand,
  ReturnWorksheetCommandHandler,
} from '../../src/main/application/worksheets/commands/ReturnWorksheet.ts';
import type { WorksheetDeps } from '../../src/main/application/worksheets/WorksheetDeps.ts';
import { cleanAgents } from '../../src/main/domain/agents/agents.ts';
import type { AgentId } from '../../src/main/domain/agents/types.ts';
import { type AmountChanges, withEdits } from '../../src/main/domain/practice/amounts.ts';
import { Worksheet } from '../../src/main/domain/worksheets/Worksheet.ts';
import type { Profile } from '../../src/shared/views/kids.ts';
import { FakeActor, FakeLocks, LIVE_CONVERSATIONS, RecordingEventLog, TODAY } from './goals.ts';
import { InMemoryAvatarRepository, InMemoryProfileRepository } from './kids.ts';
import { InMemoryRepresentationLibrary } from './representations.ts';

export const fakeAgentSetup: IAgentSetup = {
  id: 'claude',
  label: 'Claude',
  program: 'Claude Code',
  minVersion: '2.1.38',
  defaultModel: 'sonnet',
  fixedModel: null,
  efforts: ['low', 'normal', 'high'],
  models: async () => [
    { id: 'sonnet', label: 'Sonnet', hint: 'fast' },
    { id: 'opus', label: 'Opus', hint: 'thorough' },
  ],
  detect: async () => ({ state: 'missing' }),
  installStep: () => ({ command: { cmd: 'install', args: [] }, typed: 'install' }),
  updateStep: () => ({ command: { cmd: 'update', args: [] }, typed: 'update' }),
  loginStep: () => ({ command: { cmd: 'login', args: [] }, typed: 'login' }),
  loginUrl: () => undefined,
  codeWanted: () => false,
  validCode: () => true,
};

export const fakeSecondSetup: IAgentSetup = {
  ...fakeAgentSetup,
  id: 'antigravity',
  label: 'Antigravity',
  program: 'Antigravity',
};

const profile = (id: string, over: Partial<Profile> = {}): Profile => ({
  id,
  nickname: 'Kim',
  avatar: '🦉',
  age: 11,
  grade: '5',
  about: '',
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
  const library = new InMemoryRepresentationLibrary();
  const kids: IKidStore = {
    list: async () => [...profiles.values()],
    exists: async (id) => profiles.has(id),
    remove: async (id) => {
      profiles.delete(id);
    },
    read: (async (id: string, _name: string, fallback: unknown) =>
      profiles.has(id) ? { ...profiles.get(id)! } : fallback) as IKidStore['read'],
  };
  const profileRepo = new InMemoryProfileRepository(profiles);
  const createProfile = profileRepo.create.bind(profileRepo);
  profileRepo.create = async (p) => {
    created.push({ profile: p, subjects: [] });
    await createProfile(p);
  };
  const avatars = new InMemoryAvatarRepository();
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
    ids: 0,
    setupSteps: [] as string[],
    runnableAgents: ['claude'] as AgentId[],
    saved: {} as Record<string, unknown>,
    changes: [] as SettingsChange[],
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
    stop: (id: string) => stopped.push(id),
    stopAll: () => stopped.push('*'),
    agentReady: () => {},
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
    avatars,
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
    ids: { newId: (prefix: string) => `${prefix}-${++state.ids}` },
    settings: {
      current: () => ({}),
      mode: () => mode.settingsMode,
      isAdults: () => mode.adults,
      agents: () => cleanAgents(state.saved.agents),
      theme: () => 'system',
      weekStart: () => 1,
      sourceSearch: () => state.saved.sourceSearch !== false,
      lessonApproval: () => state.saved.lessonApproval ?? 'review',
      rewards: () => state.saved.rewards !== false,
      amounts: () => (state.saved.amounts ?? {}) as AmountChanges,
      save: async (c: SettingsChange) => {
        state.changes.push(c);
        const { amounts: edits, ...rest } = c;
        Object.assign(state.saved, rest);
        if (edits) state.saved.amounts = withEdits(state.saved.amounts, edits);
        return state.saved;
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
    app: {
      version: () => '1.0.0',
      applyTheme: () => {},
      restart: () => {},
      openVoiceSettings: async () => true,
      pickFolder: async () => null,
      saveFileAs: async () => null,
    },
    window: { news: () => {} },
    access,
    updates: {
      current: () => ({
        view: () => ({}),
        checkNow: async () => ({}),
        setAuto: async () => ({}),
        setChannel: async () => ({}),
        install: async (blocker: () => string | null) => {
          const reason = blocker();
          if (reason) throw new Error(reason);
          state.setupSteps.push('installed');
        },
      }),
    },
    agents: [fakeAgentSetup, fakeSecondSetup],
    get runnableAgents() {
      return state.runnableAgents;
    },
    setup: {
      view: () => ({}),
      check: async () => ({}),
      agentsChanged: () => {
        state.setupSteps.push('agentsChanged');
        return {};
      },
      install: (id: string) => {
        state.setupSteps.push(`install ${id}`);
        return {};
      },
      login: (id: string, withCode: boolean) => {
        state.setupSteps.push(`login ${id}${withCode ? ' with code' : ''}`);
        return {};
      },
      python: {
        openDownload: () => {
          state.setupSteps.push('pythonDownload');
        },
      },
      usage: async (id: string) => {
        state.setupSteps.push(`usage ${id}`);
        return { known: true, buckets: [] };
      },
      testCall: async (id: string) => {
        state.setupSteps.push(`test ${id}`);
        return { ok: true, durationMs: 1200 };
      },
    },
    logger: { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} },
    actor,
    files: { open: () => {} },
    library,
  };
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
    files: { addScan: (_kidId: string, id: string) => id + '-scan.jpg' },
    jobs: { nextId: () => 'job-9', add: () => {} },
    clock: deps.clock,
  } as unknown as WorksheetDeps;
  const k = deps as unknown as KidDeps,
    s = deps as unknown as SettingsDeps;
  const mediator = createMediator(
    [
      register(AddKidCommand, new AddKidCommandHandler(k)),
      register(RemoveKidCommand, new RemoveKidCommandHandler(k)),
      register(KeepAvatarCommand, new KeepAvatarCommandHandler(k)),
      register(RemoveAvatarCommand, new RemoveAvatarCommandHandler(k)),
      register(UpdateProfileCommand, new UpdateProfileCommandHandler(k)),
      register(ListKidsQuery, new ListKidsQueryHandler(k)),
      register(SetModeCommand, new SetModeCommandHandler(s)),
      register(SetAgentsCommand, new SetAgentsCommandHandler(s)),
      register(GetAgentsQuery, new GetAgentsQueryHandler(s)),
      register(SetWeekStartCommand, new SetWeekStartCommandHandler(s)),
      register(SetSourceSearchCommand, new SetSourceSearchCommandHandler(s)),
      register(SetLessonApprovalCommand, new SetLessonApprovalCommandHandler(s)),
      register(SetRewardsCommand, new SetRewardsCommandHandler(s)),
      register(SetPracticeAmountsCommand, new SetPracticeAmountsCommandHandler(s)),
      register(MoveFolderCommand, new MoveFolderCommandHandler(s)),
      register(GetSettingsQuery, new GetSettingsQueryHandler(s)),
      register(SetPasswordCommand, new SetPasswordCommandHandler(s)),
      register(InstallUpdateCommand, new InstallUpdateCommandHandler(s)),
      register(RunSetupStepCommand, new RunSetupStepCommandHandler(s)),
      register(TestAgentCommand, new TestAgentCommandHandler(s)),
      register(CheckAgentUsageCommand, new CheckAgentUsageCommandHandler(s)),
      register(ChooseAgentCommand, new ChooseAgentCommandHandler(s)),
      register(ReturnWorksheetCommand, new ReturnWorksheetCommandHandler(sheets)),
    ],
    standardBehaviors({
      conversations: LIVE_CONVERSATIONS,
      logger: deps.logger,
      actor,
      folder: deps.location,
      locks: new FakeLocks(),
      participants: [library, profileRepo, avatars],
      events,
      access,
    }),
  );
  return { mediator, actor, events, profiles, avatars, created, stopped, state, mode, folder, library };
}

export const fired = (w: ReturnType<typeof appMediator>) => w.events.written.flatMap((x) => x.events);
