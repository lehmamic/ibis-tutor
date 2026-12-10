// JsonMaterialRepository.ts – The kid's material entries in material.json, each with its job from the job repository
// (which saves the job). The only code that writes material.json: new entries and withdrawn ones that had no job.
import type { IJobRepository } from '../../application/abstractions/IJobRepository.ts';
import type { IMaterialRepository } from '../../application/abstractions/IMaterialRepository.ts';
import type { DomainEvent } from '../../domain/DomainEvent.ts';
import { MaterialEntry } from '../../domain/material/MaterialEntry.ts';
import type { MaterialFile } from '../../domain/material/types.ts';
import { readKidFile, writeKidFile } from '../persistence/storage.ts';

type Session = { entries: Map<string, MaterialEntry>; added: MaterialEntry[] };

export class JsonMaterialRepository implements IMaterialRepository {
  readonly #sessions = new Map<string, Session>();
  readonly #jobs: IJobRepository;

  constructor(jobs: IJobRepository) {
    this.#jobs = jobs;
  }

  begin(kidId: string): void {
    if (this.#sessions.has(kidId)) throw new Error(`A unit of work for ${kidId} is open already`);
    this.#sessions.set(kidId, { entries: new Map(), added: [] });
  }

  #open(kidId: string): Session {
    const open = this.#sessions.get(kidId);
    if (!open) throw new Error('Material is loaded for a change only inside a command (UnitOfWork)');
    return open;
  }

  async load(kidId: string, materialId: string): Promise<MaterialEntry | null> {
    const open = this.#open(kidId);
    const known = open.entries.get(materialId);
    if (known) return known;
    const file = (await this.list(kidId)).find((e) => e.id === materialId);
    if (!file) return null;
    const entry = MaterialEntry.restore(kidId, file, await this.#jobs.load(kidId, file.jobId));
    open.entries.set(materialId, entry);
    return entry;
  }

  add(entry: MaterialEntry): void {
    const open = this.#open(entry.id);
    if (!entry.job) throw new Error('New material comes with its job');
    this.#jobs.add(entry.job);
    open.entries.set(entry.file.id, entry);
    open.added.push(entry);
  }

  list(kidId: string): Promise<MaterialFile[]> {
    return readKidFile(kidId, 'material.json', []);
  }

  pendingEvents(kidId: string): DomainEvent[] {
    return [...(this.#sessions.get(kidId)?.entries.values() ?? [])].flatMap((e) => e.takeEvents());
  }

  async commit(kidId: string): Promise<void> {
    const open = this.#sessions.get(kidId);
    if (!open) return;
    const removed = new Set([...open.entries.values()].filter((e) => e.removed).map((e) => e.file.id));
    if (!removed.size && !open.added.length) return;
    const list = (await this.list(kidId)).filter((e) => !removed.has(e.id));
    await writeKidFile(kidId, 'material.json', [
      ...list,
      ...open.added.filter((e) => !removed.has(e.file.id)).map((e) => ({ ...e.file })),
    ]);
    open.added = [];
    for (const id of removed) open.entries.delete(id);
  }

  end(kidId: string): void {
    this.#sessions.delete(kidId);
  }
}
