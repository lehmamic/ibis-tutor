import { randomBytes } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

import { savedName } from '../../../shared/contracts/material.ts';
import type { IMaterialStore, MaterialUpload } from '../../application/abstractions/IMaterialStore.ts';
import type { IUnitOfWorkParticipant } from '../../application/abstractions/IUnitOfWork.ts';
import type { DomainEvent } from '../../domain/DomainEvent.ts';
import { MAX_MATERIAL_PAGES } from '../../domain/material/cleanResult.ts';
import { pdfPages } from '../jobs/pdfPages.ts';
import { kidFolder, writeFileAtomic } from '../persistence/storage.ts';

const MATERIAL = 'material';
const ORIGINALS = 'originals';
const materialFile = (kidId: string, name: string) => path.join(kidFolder(kidId), MATERIAL, path.basename(name));
const originalFile = (kidId: string, name: string) => path.join(kidFolder(kidId), ORIGINALS, path.basename(name));

export const materialPath = materialFile;
export const originalInFolder = (name: string): string => `${ORIGINALS}/${path.basename(name)}`;
export const materialInFolder = (name: string): string => `${MATERIAL}/${path.basename(name)}`;

type Pending = Map<string, Uint8Array>;

export type SavedMaterial = { files: string[]; paths: string[]; pages: number };

// Why an unreadable PDF counts as one empty page: the job then gets the guessed time instead of failing here.
async function materialPages(kidId: string, files: string[]): Promise<number> {
  let pages = 0;
  for (const f of files)
    pages += /\.pdf$/i.test(f) ? pdfPages(await fs.readFile(materialFile(kidId, f)).catch(() => Buffer.alloc(0))) : 1;
  return Math.min(MAX_MATERIAL_PAGES, Math.max(1, pages));
}

async function exists(file: string): Promise<boolean> {
  try {
    await fs.access(file);
    return true;
  } catch {
    return false;
  }
}

export async function savedMaterial(kidId: string, names: string[]): Promise<SavedMaterial | null> {
  const files = names.map((n) => path.basename(n));
  for (const f of files) if (!(await exists(materialFile(kidId, f)))) return null;
  return { files, paths: files.map((f) => `${MATERIAL}/${f}`), pages: await materialPages(kidId, files) };
}

const PREVIEW_TYPES: Record<string, string> = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png' };
// Why a limit: the picture goes through IPC as text, and a phone photo above this is too heavy for a small preview.
const MAX_PREVIEW_BYTES = 4 * 1024 * 1024;

export class FileMaterialStore implements IMaterialStore, IUnitOfWorkParticipant {
  readonly #open = new Map<string, Pending>();

  begin(kidId: string): void {
    this.#open.set(kidId, new Map());
  }

  addUpload(kidId: string, files: MaterialUpload[]): string[] {
    const pending = this.#open.get(kidId);
    if (!pending) throw new Error('Material is added only inside a command (UnitOfWork)');
    // Why the random part: two uploads in the same millisecond never share a name.
    const stamp = `${Date.now()}-${randomBytes(3).toString('hex')}`;
    // Why the index: the same name twice in one upload stays two files.
    const saved = files.map((f, i) => savedName(stamp, i, path.basename(f.name)));
    files.forEach((f, i) => pending.set(materialFile(kidId, saved[i]), new Uint8Array(f.bytes.slice(0))));
    return saved;
  }

  // Why no HEIC and no PDF: the window cannot show them, so the row shows an icon instead.
  async preview(kidId: string, file: string): Promise<string | null> {
    const type = PREVIEW_TYPES[path.extname(file).toLowerCase()];
    if (!type) return null;
    const saved = materialFile(kidId, file);
    try {
      if ((await fs.stat(saved)).size > MAX_PREVIEW_BYTES) return null;
      return `data:${type};base64,${(await fs.readFile(saved)).toString('base64')}`;
    } catch {
      // Why silent: a file that is gone simply has no preview; the row still shows its name.
      return null;
    }
  }

  addOriginal(kidId: string, name: string, bytes: Uint8Array): void {
    const pending = this.#open.get(kidId);
    if (!pending) throw new Error('An original is added only inside a command (UnitOfWork)');
    pending.set(originalFile(kidId, name), bytes);
  }

  async original(kidId: string, name: string): Promise<string | null> {
    const bytes = await this.originalBytes(kidId, name);
    return bytes ? `data:image/png;base64,${Buffer.from(bytes).toString('base64')}` : null;
  }

  async originalBytes(kidId: string, name: string): Promise<Uint8Array | null> {
    try {
      return await fs.readFile(originalFile(kidId, name));
    } catch {
      // Why silent: a task whose crop is gone is shown without it.
      return null;
    }
  }

  pendingEvents(): DomainEvent[] {
    return [];
  }

  async commit(kidId: string): Promise<void> {
    const pending = this.#open.get(kidId);
    if (!pending) return;
    for (const [file, bytes] of pending) await writeFileAtomic(file, bytes);
    pending.clear();
  }

  end(kidId: string): void {
    this.#open.delete(kidId);
  }
}
