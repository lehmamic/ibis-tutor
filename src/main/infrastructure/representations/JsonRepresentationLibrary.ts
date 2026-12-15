import fs from 'node:fs/promises';
import path from 'node:path';

import type { IRepresentationLibrary } from '../../application/abstractions/IRepresentationLibrary.ts';
import type { DomainEvent } from '../../domain/DomainEvent.ts';
import { originalName, RepresentationLibrary } from '../../domain/representations/RepresentationLibrary.ts';
import type { LibraryFile, RepresentationSource, TemplateEntry } from '../../domain/representations/types.ts';
import { HOME, locked, readJson, writeFileAtomic, writeJson } from '../persistence/storage.ts';

const LIBRARY_LOCK = 'representations';
const LIBRARY_FILE = 'library.json';
const ID = /^[a-z0-9-]{1,40}$/;

// Why loose: a broken entry is left out instead of breaking the whole library.
function cleanFile(x: unknown): LibraryFile {
  const list = x && typeof x === 'object' ? (x as { templates?: unknown }).templates : undefined;
  if (!Array.isArray(list)) return { templates: [] };
  const templates = list.filter(
    (t): t is TemplateEntry =>
      !!t &&
      typeof t === 'object' &&
      typeof t.id === 'string' &&
      ID.test(t.id) &&
      typeof t.name === 'string' &&
      Array.isArray(t.keywords) &&
      Array.isArray(t.versions),
  );
  return { templates: templates.map((t) => ({ ...t, description: String(t.description ?? '') })) };
}

export class JsonRepresentationLibrary implements IRepresentationLibrary {
  readonly #sessions = new Map<string, RepresentationLibrary | null>();
  readonly #folder: () => string;

  constructor(folder: () => string = () => path.join(HOME, 'representations')) {
    this.#folder = folder;
  }

  begin(kidId: string): void {
    this.#sessions.set(kidId, null);
  }

  async load(kidId: string): Promise<RepresentationLibrary> {
    if (!this.#sessions.has(kidId))
      throw new Error('The library is loaded for a change only inside a command (UnitOfWork)');
    const open = this.#sessions.get(kidId);
    if (open) return open;
    const library = await this.read();
    this.#sessions.set(kidId, library);
    return library;
  }

  async read(): Promise<RepresentationLibrary> {
    return RepresentationLibrary.restore(cleanFile(await readJson(this.#file(), null)));
  }

  async original(source: RepresentationSource): Promise<string | null> {
    if (!ID.test(source.id) || !Number.isInteger(source.version)) return null;
    try {
      const bytes = await fs.readFile(path.join(this.#folder(), source.id, originalName(source.version)));
      return `data:image/png;base64,${bytes.toString('base64')}`;
    } catch {
      // Why silent: a version without a crop shows only the replica.
      return null;
    }
  }

  pendingEvents(): DomainEvent[] {
    return [];
  }

  // Why re-read under the lock: another kid's command may have changed the library since this one loaded it.
  async commit(kidId: string): Promise<void> {
    const changes = this.#sessions.get(kidId)?.changes ?? [];
    if (!changes.length) return;
    await locked(LIBRARY_LOCK, async () => {
      const fresh = await this.read();
      fresh.replay(changes);
      for (const change of changes) {
        if (change.type !== 'propose' || !change.proposal.original) continue;
        const file = path.join(this.#folder(), change.id, originalName(change.version));
        await writeFileAtomic(file, change.proposal.original.bytes);
      }
      await writeJson(this.#file(), fresh.toFile());
    });
    this.#sessions.set(kidId, null);
  }

  end(kidId: string): void {
    this.#sessions.delete(kidId);
  }

  #file(): string {
    return path.join(this.#folder(), LIBRARY_FILE);
  }
}
