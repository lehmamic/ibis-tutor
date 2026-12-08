// goals.ts – In-memory stand-ins for what the goal use cases need: no files, no Electron, a fixed day.
import type { Actor, ICurrentActor } from "../../src/main/application/abstractions/ICurrentActor.ts";
import type { IEventLog } from "../../src/main/application/abstractions/IEventLog.ts";
import type { ILockManager, LockScope } from "../../src/main/application/abstractions/ILockManager.ts";
import type { PlanSettings } from "../../src/main/application/abstractions/IPlanSettings.ts";
import type { GoalDeps } from "../../src/main/application/goals/GoalDeps.ts";
import type { DomainEvent } from "../../src/main/domain/DomainEvent.ts";
import type { GoalFiles } from "../../src/main/domain/goals/GoalBook.ts";
import { GoalBookSessions, type GoalFileName } from "../../src/main/infrastructure/persistence/GoalBookSessions.ts";
import type { Topic } from "../../src/shared/types.ts";

export const TODAY = "2026-12-07"; // a Monday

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

export class FakeTopics {
  readonly topics: Topic[] = [];
  made = 0;

  async list(): Promise<Topic[]> {
    return copy(this.topics);
  }

  async findOrMake(_kidId: string, subject: string, name: string): Promise<Topic> {
    const found = this.topics.find((t) => t.subject === subject && t.name.toLowerCase() === name.toLowerCase() && !t.mergedInto);
    if (found) return found;
    const topic: Topic = { id: `tp-new-${++this.made}`, subject, name, status: "active", created: TODAY };
    this.topics.push(topic);
    return topic;
  }
}

export class FakeActor implements ICurrentActor {
  actor: Actor = "kid";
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
    this.order.push("events");
    this.written.push({ kidId, events });
  }
}

// Locks like storage.locked: one after the other per key; records the order the keys are taken in.
export class FakeLocks implements ILockManager {
  readonly taken: string[] = [];
  readonly #tails = new Map<string, Promise<unknown>>();

  run<T>(kidId: string, scopes: LockScope[], work: () => Promise<T>): Promise<T> {
    const keys = (["content", "plan"] as LockScope[]).filter((s) => scopes.includes(s)).map((s) => `${kidId}/${s}`);
    const take = (i: number): Promise<T> => {
      if (i === keys.length) return work();
      const key = keys[i];
      const run = (this.#tails.get(key) ?? Promise.resolve()).then(() => {
        this.taken.push(key);
        return take(i + 1);
      });
      this.#tails.set(key, run.catch(() => {}));
      return run;
    };
    return take(0);
  }
}

export function goalDeps(options: { subjects?: string[]; settings?: Partial<PlanSettings> } = {}) {
  const goals = new InMemoryGoalRepository();
  const topics = new FakeTopics();
  const actor = new FakeActor();
  let id = 0;
  const subjects = options.subjects ?? ["fr", "ma"];
  const settings: PlanSettings = { maxMinutes: 40, freeDays: [3, 6], dayLimits: {}, ...options.settings };
  const deps: GoalDeps = {
    goals,
    topics,
    subjects: { exists: async (_kid, subject) => subjects.includes(subject) },
    planSettings: { read: async () => copy(settings) },
    clock: { today: () => TODAY, now: () => `${TODAY}T10:00:00.000Z` },
    ids: { newId: (prefix) => `${prefix}-${++id}` },
    actor,
  };
  return { deps, goals, topics, actor, settings };
}
