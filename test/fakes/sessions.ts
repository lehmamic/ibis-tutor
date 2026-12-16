import type { IDayTimesRepository } from '../../src/main/application/abstractions/IDayTimesRepository.ts';
import type { ILearningStateRepository } from '../../src/main/application/abstractions/ILearningStateRepository.ts';
import type { ISessionRepository } from '../../src/main/application/abstractions/ISessionRepository.ts';
import type { DomainEvent } from '../../src/main/domain/DomainEvent.ts';
import { type DayMinutes, DayTimes, type DayTimesFiles } from '../../src/main/domain/goals/DayTimes.ts';
import type { Session } from '../../src/main/domain/kids/types.ts';
import { type LearningStateFiles, LearningStates } from '../../src/main/domain/methods/LearningStates.ts';
import type { ItemStates } from '../../src/main/domain/methods/types.ts';
import { SessionRecord } from '../../src/main/domain/progress/SessionRecord.ts';
import { AggregateSessions } from '../../src/main/infrastructure/persistence/AggregateSessions.ts';

const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value));

type Store<T> = { get: () => T; set: (value: T) => void };

export class InMemorySessionRepository implements ISessionRepository {
  readonly saved: Session[];
  readonly #files: string[] = [];
  readonly #open = new Map<string, Map<string, SessionRecord>>();
  #added = new Set<string>();
  #count = 0;

  constructor(saved: Session[] = []) {
    this.saved = saved;
  }

  begin(kidId: string): void {
    this.#open.set(kidId, new Map());
    this.#added = new Set();
  }

  #records(kidId: string): Map<string, SessionRecord> {
    const open = this.#open.get(kidId);
    if (!open) throw new Error('only inside a command');
    return open;
  }

  add(kidId: string, session: Session, id?: string): string {
    const file = id === undefined ? `session-${++this.#count}.json` : `${id}.json`;
    this.#records(kidId).set(file, SessionRecord.restore(file, copy(session)));
    this.#added.add(file);
    return file;
  }

  async load(kidId: string, file: string): Promise<SessionRecord | null> {
    const records = this.#records(kidId);
    const at = this.#files.indexOf(file);
    if (!records.has(file) && at >= 0) records.set(file, SessionRecord.restore(file, copy(this.saved[at])));
    return records.get(file) ?? null;
  }

  ofPractice(kidId: string, id: string): Promise<SessionRecord | null> {
    return this.load(kidId, `${id}.json`);
  }

  async recent(_kidId: string, count: number): Promise<Session[]> {
    return copy(this.saved).reverse().slice(0, count);
  }

  added(kidId: string): Session[] {
    const open = this.#open.get(kidId);
    return [...this.#added].flatMap((file) => open?.get(file)?.toFile() ?? []);
  }

  async subjectsWithSessions(): Promise<Set<string>> {
    return new Set(this.saved.map((s) => s.subject));
  }

  pendingEvents(): DomainEvent[] {
    return [];
  }

  async commit(kidId: string): Promise<void> {
    for (const record of this.#open.get(kidId)?.values() ?? []) {
      if (!this.#added.has(record.file) && !record.changed) continue;
      const at = this.#files.indexOf(record.file);
      if (at >= 0) this.saved[at] = record.toFile();
      else {
        this.#files.push(record.file);
        this.saved.push(record.toFile());
      }
    }
    this.#added = new Set();
  }

  end(kidId: string): void {
    this.#open.delete(kidId);
  }
}

export class InMemoryLearningStateRepository
  extends AggregateSessions<LearningStateFiles, LearningStates>
  implements ILearningStateRepository
{
  protected readonly fileNames: readonly 'states'[] = ['states'];
  readonly #store: Store<ItemStates>;

  constructor(store: Store<ItemStates>) {
    super();
    this.#store = store;
  }

  protected async readFiles(): Promise<LearningStateFiles> {
    return { states: copy(this.#store.get()) };
  }

  protected async writeFile(_kidId: string, _name: 'states', content: ItemStates): Promise<void> {
    this.#store.set(copy(content));
  }

  protected restore(kidId: string, files: LearningStateFiles): LearningStates {
    return LearningStates.restore(kidId, files.states);
  }
}

export class InMemoryDayTimesRepository
  extends AggregateSessions<DayTimesFiles, DayTimes>
  implements IDayTimesRepository
{
  protected readonly fileNames: readonly 'days'[] = ['days'];
  readonly #store: Store<DayMinutes>;

  constructor(store: Store<DayMinutes>) {
    super();
    this.#store = store;
  }

  protected async readFiles(): Promise<DayTimesFiles> {
    return { days: copy(this.#store.get()) };
  }

  protected async writeFile(_kidId: string, _name: 'days', content: DayMinutes): Promise<void> {
    this.#store.set(copy(content));
  }

  protected restore(kidId: string, files: DayTimesFiles): DayTimes {
    return DayTimes.restore(kidId, files.days);
  }
}
