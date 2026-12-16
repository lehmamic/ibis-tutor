import fs from 'node:fs/promises';
import path from 'node:path';

import type { ILogger } from '../../application/abstractions/ILogger.ts';
import type { IRunningPractices } from '../../application/abstractions/IRunningPractices.ts';
import type { DomainEvent } from '../../domain/DomainEvent.ts';
import { Practice } from '../../domain/practice/Practice.ts';
import type { PracticeKind, PracticeState } from '../../domain/practice/types.ts';
import { kidFolder, readJson, writeJson } from '../persistence/storage.ts';
import { appLogger } from '../system/SwitchableLogger.ts';

const FILES: Record<PracticeKind, string> = { alone: 'alone.json', ibis: 'current.json' };

export const practiceFile = (kidId: string, kind: PracticeKind): string =>
  path.join(kidFolder(kidId), 'tutor', FILES[kind]);

export class FileRunningPractices implements IRunningPractices {
  readonly #memory = new Map<string, Practice>();
  readonly #touched = new Map<string, Set<Practice>>();
  readonly #committed = new Set<string>();
  readonly #writes = new Map<string, Promise<void>>();
  private readonly logger: ILogger;

  constructor(logger: ILogger) {
    this.logger = logger;
  }

  #key = (kidId: string, kind: PracticeKind) => `${kidId}/${kind}`;

  begin(kidId: string): void {
    this.#touched.set(kidId, new Set());
    this.#committed.delete(kidId);
  }

  async load(kidId: string, kind: PracticeKind): Promise<Practice | null> {
    const practice = this.#memory.get(this.#key(kidId, kind)) ?? (await this.#fromFile(kidId, kind));
    if (!practice) return null;
    this.#memory.set(this.#key(kidId, kind), practice);
    this.#touched.get(kidId)?.add(practice);
    return practice;
  }

  async peek(kidId: string, kind: PracticeKind): Promise<Practice | null> {
    return this.#memory.get(this.#key(kidId, kind)) ?? (await this.#fromFile(kidId, kind));
  }

  start(practice: Practice): void {
    this.#memory.set(this.#key(practice.id, practice.info.kind), practice);
    this.#touched.get(practice.id)?.add(practice);
  }

  pendingEvents(kidId: string): DomainEvent[] {
    return [...(this.#touched.get(kidId) ?? [])].flatMap((p) => p.takeEvents());
  }

  async commit(kidId: string): Promise<void> {
    const saves = [...(this.#touched.get(kidId) ?? [])].map((practice) => this.save(practice));
    await Promise.all(saves);
    this.#committed.add(kidId);
  }

  end(kidId: string): void {
    if (!this.#committed.delete(kidId)) this.#forget(this.#touched.get(kidId));
    this.#touched.delete(kidId);
  }

  // Why: a command that failed before its save may have finished or replaced a practice in memory; the next load must
  // read what is on disk again.
  #forget(touched: Set<Practice> | undefined): void {
    if (!touched?.size) return;
    for (const [key, practice] of this.#memory) if (touched.has(practice)) this.#memory.delete(key);
  }

  save(practice: Practice): Promise<void> {
    const kidId = practice.id;
    const { kind } = practice.info;
    const key = this.#key(kidId, kind);
    const file = practiceFile(kidId, kind);
    const inMemory = this.#memory.get(key);
    const replacedByNewer = inMemory && inMemory !== practice;
    if (replacedByNewer) return this.#writes.get(file) ?? Promise.resolve();
    if (practice.isDone && inMemory === practice) this.#memory.delete(key);
    const state = practice.isDone ? null : practice.toState();
    const write = (this.#writes.get(file) ?? Promise.resolve()).then(() =>
      state ? writeJson(file, state) : fs.rm(file, { force: true }),
    );
    this.#writes.set(
      file,
      write.catch((e) => this.logger.error('practice', 'practice.notSaved', { kid: kidId, kind }, e)),
    );
    return write;
  }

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
      this.logger.warn('practice', 'practice.broken', { kid: kidId, kind }, e);
      await fs
        .rm(file, { force: true })
        .catch((removeError) =>
          this.logger.warn('practice', 'practice.broken.notRemoved', { kid: kidId, kind }, removeError),
        );
      return null;
    }
  }
}

export const runningPractices = new FileRunningPractices(appLogger);
