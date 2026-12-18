import type { Actor, ICurrentActor } from '../../src/main/application/abstractions/ICurrentActor.ts';
import type { IEventLog } from '../../src/main/application/abstractions/IEventLog.ts';
import type { ILockManager, LockScope } from '../../src/main/application/abstractions/ILockManager.ts';
import type { PlanSettings } from '../../src/main/application/abstractions/IPlanSettings.ts';
import type { Conversations } from '../../src/main/application/behaviors/AuthorizationBehavior.ts';
import { createMediator, register } from '../../src/main/application/behaviors/createMediator.ts';
import { standardBehaviors } from '../../src/main/application/behaviors/index.ts';
import {
  AddAppointmentCommand,
  AddAppointmentCommandHandler,
} from '../../src/main/application/goals/commands/AddAppointment.ts';
import { AddGoalCommand, AddGoalCommandHandler } from '../../src/main/application/goals/commands/AddGoal.ts';
import {
  DeleteAppointmentCommand,
  DeleteAppointmentCommandHandler,
} from '../../src/main/application/goals/commands/DeleteAppointment.ts';
import { PlanGoalCommand, PlanGoalCommandHandler } from '../../src/main/application/goals/commands/PlanGoal.ts';
import { RemoveGoalCommand, RemoveGoalCommandHandler } from '../../src/main/application/goals/commands/RemoveGoal.ts';
import {
  SyncAppointmentsCommand,
  SyncAppointmentsCommandHandler,
} from '../../src/main/application/goals/commands/SyncAppointments.ts';
import { UpdateGoalCommand, UpdateGoalCommandHandler } from '../../src/main/application/goals/commands/UpdateGoal.ts';
import {
  UpdatePlanStepCommand,
  UpdatePlanStepCommandHandler,
} from '../../src/main/application/goals/commands/UpdatePlanStep.ts';
import type { GoalDeps } from '../../src/main/application/goals/GoalDeps.ts';
import { GetPlanQuery, GetPlanQueryHandler } from '../../src/main/application/goals/queries/GetPlan.ts';
import { GetTodayQuery, GetTodayQueryHandler } from '../../src/main/application/goals/queries/GetToday.ts';
import { ResolveScopeQuery, ResolveScopeQueryHandler } from '../../src/main/application/goals/queries/ResolveScope.ts';
import { ContentBook } from '../../src/main/domain/content/ContentBook.ts';
import type { Task, Word } from '../../src/main/domain/content/types.ts';
import type { DomainEvent } from '../../src/main/domain/DomainEvent.ts';
import type { GoalEvent } from '../../src/main/domain/goals/events.ts';
import type { GoalFiles } from '../../src/main/domain/goals/GoalBook.ts';
import { LessonBook } from '../../src/main/domain/lessons/LessonBook.ts';
import type { LessonsFile } from '../../src/main/domain/lessons/types.ts';
import type { Job, MaterialFile } from '../../src/main/domain/material/types.ts';
import { LearningStates } from '../../src/main/domain/methods/LearningStates.ts';
import type { ItemStates } from '../../src/main/domain/methods/types.ts';
import { withSuggestions } from '../../src/main/domain/practice/amounts.ts';
import { SubjectList } from '../../src/main/domain/subjects/SubjectList.ts';
import type { TopicFiles } from '../../src/main/domain/topics/TopicBook.ts';
import type { TopicProps } from '../../src/main/domain/topics/types.ts';
import { GoalBookSessions, type GoalFileName } from '../../src/main/infrastructure/persistence/GoalBookSessions.ts';
import { TopicBookSessions } from '../../src/main/infrastructure/persistence/TopicBookSessions.ts';
import { testMethods } from './methods.ts';
import { InMemoryDayTimesRepository } from './sessions.ts';

// Why: a Monday, the first day of the week by default.
export const TODAY = '2026-12-07';

const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value));

export class InMemoryGoalRepository extends GoalBookSessions {
  readonly files = new Map<string, GoalFiles>();
  readonly writes: GoalFileName[] = [];

  seed(kidId: string, files: Partial<GoalFiles>): void {
    this.files.set(kidId, { goals: [], plan: [], appointments: [], ...copy(files) });
  }

  of(kidId: string): GoalFiles {
    return this.files.get(kidId) ?? { goals: [], plan: [], appointments: [] };
  }

  protected async readFiles(kidId: string): Promise<GoalFiles> {
    return copy(this.of(kidId));
  }

  protected async writeFile<N extends GoalFileName>(kidId: string, name: N, content: GoalFiles[N]): Promise<void> {
    this.files.set(kidId, { ...this.of(kidId), [name]: copy(content) });
    this.writes.push(name);
  }
}

export class InMemoryTopicRepository extends TopicBookSessions {
  readonly topics: TopicProps[] = [];
  made = 0;

  protected async readFiles(): Promise<TopicFiles> {
    return { topics: copy(this.topics) };
  }

  protected async writeFile(_kidId: string, _name: 'topics', content: TopicFiles['topics']): Promise<void> {
    this.made += content.filter((t) => !this.topics.some((x) => x.id === t.id)).length;
    this.topics.splice(0, this.topics.length, ...copy(content));
  }
}

export const LIVE_CONVERSATIONS: Conversations = { isLive: () => true };

export class FakeActor implements ICurrentActor {
  actor: Actor = 'kid';
  parentsOpen = false;
  touched = 0;

  parentsPresent(): boolean {
    return this.parentsOpen;
  }

  keepParentsPresent(): void {
    this.touched++;
  }
}

export class RecordingEventLog implements IEventLog {
  readonly written: { kidId: string; events: DomainEvent[] }[] = [];
  readonly order: string[];

  constructor(order: string[] = []) {
    this.order = order;
  }

  async write(kidId: string, events: DomainEvent[]): Promise<void> {
    this.order.push('events');
    this.written.push({ kidId, events });
  }
}

export class FakeLocks implements ILockManager {
  readonly taken: string[] = [];
  readonly #tails = new Map<string, Promise<unknown>>();

  run<T>(kidId: string, scopes: LockScope[], work: () => Promise<T>): Promise<T> {
    const keys = (['content', 'plan'] as LockScope[]).filter((s) => scopes.includes(s)).map((s) => `${kidId}/${s}`);
    const take = (i: number): Promise<T> => {
      if (i === keys.length) return work();
      const key = keys[i];
      const run = (this.#tails.get(key) ?? Promise.resolve()).then(() => {
        this.taken.push(key);
        return take(i + 1);
      });
      this.#tails.set(
        key,
        run.catch(() => {}),
      );
      return run;
    };
    return take(0);
  }
}

const goalSubject = (id: string) => ({ id, name: id, color: '#24365e', book: '', material: 0 });

export function goalDeps(options: { subjects?: string[]; settings?: Partial<PlanSettings> } = {}) {
  const goals = new InMemoryGoalRepository();
  const topics = new InMemoryTopicRepository();
  const actor = new FakeActor();
  let id = 0;
  let made = 0;
  const subjects = options.subjects ?? ['fr', 'ma'];
  const settings: PlanSettings = {
    maxMinutes: 40,
    freeDays: [3, 6],
    dayLimits: {},
    amounts: withSuggestions({}),
    ...options.settings,
  };
  const days = new InMemoryDayTimesRepository({
    get: () => settings.dayLimits,
    set: (value) => {
      settings.dayLimits = value;
    },
  });
  const content = { words: [] as Word[], tasks: [] as Task[] };
  const learning = { states: {} as ItemStates };
  const materials = { files: [] as MaterialFile[], jobs: [] as Job[] };
  const lessons: LessonsFile = [];
  const deps: GoalDeps = {
    goals,
    topics,
    subjects: {
      exists: async (_kid, subject) => subjects.includes(subject),
      read: async (kidId) => SubjectList.restore(kidId, subjects.map(goalSubject)),
    },
    content: { read: async (kidId) => ContentBook.restore(kidId, copy(content)) },
    learning: { read: async (kidId) => LearningStates.restore(kidId, copy(learning.states)) },
    methods: testMethods,
    materials: { list: async () => copy(materials.files) },
    jobs: { readAll: async () => copy(materials.jobs) },
    lessons: { read: async (kidId) => LessonBook.restore(kidId, copy(lessons)) },
    planSettings: { read: async () => copy(settings) },
    days,
    clock: { today: () => TODAY, now: () => `${TODAY}T10:00:00.000Z` },
    ids: { newId: (prefix) => (prefix === 'tp' ? `tp-new-${++made}` : `${prefix}-${++id}`) },
    actor,
  };
  return { deps, goals, topics, days, actor, settings, content, learning, materials, lessons };
}

const KID = 'kim';

export function goalMediator(options: Parameters<typeof goalDeps>[0] = {}) {
  const world = goalDeps(options);
  const events = new RecordingEventLog();
  const { deps } = world;
  const mediator = createMediator(
    [
      register(AddGoalCommand, new AddGoalCommandHandler(deps)),
      register(UpdateGoalCommand, new UpdateGoalCommandHandler(deps)),
      register(RemoveGoalCommand, new RemoveGoalCommandHandler(deps)),
      register(PlanGoalCommand, new PlanGoalCommandHandler(deps)),
      register(UpdatePlanStepCommand, new UpdatePlanStepCommandHandler(deps)),
      register(AddAppointmentCommand, new AddAppointmentCommandHandler(deps)),
      register(DeleteAppointmentCommand, new DeleteAppointmentCommandHandler(deps)),
      register(SyncAppointmentsCommand, new SyncAppointmentsCommandHandler(deps)),
      register(GetPlanQuery, new GetPlanQueryHandler(deps)),
      register(GetTodayQuery, new GetTodayQueryHandler(deps)),
      register(ResolveScopeQuery, new ResolveScopeQueryHandler(deps)),
    ],
    standardBehaviors({
      conversations: LIVE_CONVERSATIONS,
      logger: { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} },
      actor: world.actor,
      folder: { missing: false, moving: false },
      locks: new FakeLocks(),
      participants: [world.topics, world.goals, world.days],
      events,
    }),
  );
  const as = (actor: Actor) => {
    world.actor.actor = actor;
    return mediator;
  };
  const told = () => events.written.flatMap((w) => w.events as GoalEvent[]);
  const files = () => world.goals.of(KID);
  return { ...world, as, told, files };
}
