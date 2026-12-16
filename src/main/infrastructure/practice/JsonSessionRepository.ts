import path from 'node:path';

import type { ISessionRepository } from '../../application/abstractions/ISessionRepository.ts';
import type { DomainEvent } from '../../domain/DomainEvent.ts';
import type { Session } from '../../domain/kids/types.ts';
import { SessionRecord } from '../../domain/progress/SessionRecord.ts';
import { kidFolder, readJson, recentSessions, writeJson } from '../persistence/storage.ts';

const SESSION_FILE = /^[\w.-]+\.json$/;
const ALL_SESSIONS = 10_000;

type Open = { records: Map<string, SessionRecord>; added: Set<string> };

const sessionsFolder = (kidId: string) => path.join(kidFolder(kidId), 'sessions');

function sessionPath(kidId: string, file: string): string {
  if (!SESSION_FILE.test(file)) throw new Error('Invalid session file');
  return path.join(sessionsFolder(kidId), file);
}

function fixedName(id: string): string {
  const file = id.replace(/[:.]/g, '-') + '.json';
  if (!SESSION_FILE.test(file)) throw new Error('Invalid session id');
  return file;
}

export class JsonSessionRepository implements ISessionRepository {
  readonly #open = new Map<string, Open>();
  #lastName = '';

  begin(kidId: string): void {
    if (this.#open.has(kidId)) throw new Error(`A unit of work for ${kidId} is open already`);
    this.#open.set(kidId, { records: new Map(), added: new Set() });
  }

  #session(kidId: string): Open {
    const open = this.#open.get(kidId);
    if (!open) throw new Error('A session is saved or changed only inside a command (UnitOfWork)');
    return open;
  }

  #newName(): string {
    let name = new Date().toISOString().replace(/[:.]/g, '-') + '.json';
    // Why: two sessions in the same millisecond must not share a file.
    if (name <= this.#lastName) name = this.#lastName.replace(/\.json$/, '') + '-1.json';
    this.#lastName = name;
    return name;
  }

  add(kidId: string, session: Session, id?: string): string {
    const open = this.#session(kidId);
    const file = id === undefined ? this.#newName() : fixedName(id);
    open.records.set(file, SessionRecord.restore(file, session));
    open.added.add(file);
    return file;
  }

  async load(kidId: string, file: string): Promise<SessionRecord | null> {
    const open = this.#session(kidId);
    const known = open.records.get(file);
    if (known) return known;
    const saved = await readJson<Session | null>(sessionPath(kidId, file), null);
    if (!saved) return null;
    const record = SessionRecord.restore(file, saved);
    open.records.set(file, record);
    return record;
  }

  ofPractice(kidId: string, id: string): Promise<SessionRecord | null> {
    return this.load(kidId, fixedName(id));
  }

  recent(kidId: string, count: number): Promise<Session[]> {
    return recentSessions(kidId, count);
  }

  added(kidId: string): Session[] {
    const open = this.#open.get(kidId);
    if (!open) return [];
    return [...open.added].flatMap((file) => open.records.get(file)?.toFile() ?? []);
  }

  async subjectsWithSessions(kidId: string): Promise<Set<string>> {
    return new Set((await recentSessions(kidId, ALL_SESSIONS)).map((s) => s.subject));
  }

  pendingEvents(): DomainEvent[] {
    return [];
  }

  async commit(kidId: string): Promise<void> {
    const open = this.#open.get(kidId);
    if (!open) return;
    for (const record of open.records.values())
      if (open.added.has(record.file) || record.changed)
        await writeJson(sessionPath(kidId, record.file), record.toFile());
    this.#open.set(kidId, { records: new Map(), added: new Set() });
  }

  end(kidId: string): void {
    this.#open.delete(kidId);
  }
}
