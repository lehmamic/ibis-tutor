// FileRunningPractices.ts – The running practices in memory, one per kid and kind, each with its copy in the kid's
// folder for a crash: tutor/alone.json (alone) and tutor/current.json (with Ibis, the same file as before). The
// writes of one file go one after the other. A broken or unknown file is ignored (logged), never a crash.
import fs from 'node:fs/promises';
import path from 'node:path';

import type { ILogger } from '../../application/abstractions/ILogger.ts';
import type { IRunningPractices } from '../../application/abstractions/IRunningPractices.ts';
import type { DomainEvent } from '../../domain/DomainEvent.ts';
import { Practice } from '../../domain/practice/Practice.ts';
import type { PracticeKind, PracticeState } from '../../domain/practice/types.ts';
import { kidFolder, readJson, writeJson } from '../persistence/storage.ts';
import { consoleLogger } from '../system/ConsoleLogger.ts';

const FILES: Record<PracticeKind, string> = { alone: 'alone.json', ibis: 'current.json' };

export const practiceFile = (kidId: string, kind: PracticeKind): string =>
  path.join(kidFolder(kidId), 'tutor', FILES[kind]);

export class FileRunningPractices implements IRunningPractices {
  readonly #memory = new Map<string, Practice>();
  readonly #touched = new Map<string, Set<Practice>>();
  readonly #writes = new Map<string, Promise<void>>();
  private readonly logger: ILogger;

  constructor(logger: ILogger) {
    this.logger = logger;
  }

  #key = (kidId: string, kind: PracticeKind) => `${kidId}/${kind}`;

  begin(kidId: string): void {
    this.#touched.set(kidId, new Set());
  }

  async load(kidId: string, kind: PracticeKind): Promise<Practice | null> {
    const practice = this.#memory.get(this.#key(kidId, kind)) ?? (await this.#fromFile(kidId, kind));
    if (!practice) return null;
    this.#memory.set(this.#key(kidId, kind), practice);
    this.#touched.get(kidId)?.add(practice);
    return practice;
  }

  start(practice: Practice): void {
    this.#memory.set(this.#key(practice.id, practice.info.kind), practice);
    this.#touched.get(practice.id)?.add(practice);
  }

  pendingEvents(kidId: string): DomainEvent[] {
    return [...(this.#touched.get(kidId) ?? [])].flatMap((p) => p.takeEvents());
  }

  async commit(kidId: string): Promise<void> {
    for (const practice of this.#touched.get(kidId) ?? []) await this.save(practice);
  }

  end(kidId: string): void {
    this.#touched.delete(kidId);
  }

  // Outside a command: a practice with Ibis is made by its episode, and Ibis changes it through its tools.
  register(practice: Practice, save: boolean): void {
    this.#memory.set(this.#key(practice.id, practice.info.kind), practice);
    if (save) this.save(practice).catch(() => {});
  }

  // Writes the practice to its file; a finished one leaves memory and its file goes. An older practice that a newer
  // one of the same kind replaced in memory leaves the file alone: it belongs to the newer one.
  save(practice: Practice): Promise<void> {
    const kidId = practice.id;
    const { kind } = practice.info;
    const key = this.#key(kidId, kind);
    const file = practiceFile(kidId, kind);
    const inMemory = this.#memory.get(key);
    if (inMemory && inMemory !== practice) return this.#writes.get(file) ?? Promise.resolve();
    if (practice.isDone && inMemory === practice) this.#memory.delete(key);
    const state = practice.isDone ? null : practice.toState();
    const write = (this.#writes.get(file) ?? Promise.resolve())
      .then(() => (state ? writeJson(file, state) : fs.rm(file, { force: true })))
      .catch((e) => this.logger.error(`[practice] saving ${file} failed`, e));
    this.#writes.set(file, write);
    return write;
  }

  // Resolves when what was saved so far is on disk (for tests).
  saved(kidId: string, kind: PracticeKind): Promise<void> {
    return this.#writes.get(practiceFile(kidId, kind)) ?? Promise.resolve();
  }

  async #fromFile(kidId: string, kind: PracticeKind): Promise<Practice | null> {
    const file = practiceFile(kidId, kind);
    await this.saved(kidId, kind);
    const state = await readJson<unknown>(file, null);
    if (state === null) return null;
    try {
      if (typeof state !== 'object' || Array.isArray(state)) throw new Error('not an object');
      return Practice.restore(kidId, { ...(state as PracticeState), kind });
    } catch (e) {
      this.logger.error(`[practice] ${file} is broken and is left out`, e);
      await fs.rm(file, { force: true }).catch(() => {});
      return null;
    }
  }
}

// The one store of running practices: the practice episode registers its own, the practice commands use it.
export const runningPractices = new FileRunningPractices(consoleLogger);
