import { randomBytes } from 'node:crypto';
import path from 'node:path';

import { savedName } from '../../../shared/contracts/material.ts';
import type { IMaterialStore, MaterialUpload } from '../../application/abstractions/IMaterialStore.ts';
import type { IUnitOfWorkParticipant } from '../../application/abstractions/IUnitOfWork.ts';
import type { DomainEvent } from '../../domain/DomainEvent.ts';
import { kidFolder, writeFileAtomic } from '../persistence/storage.ts';

const materialFile = (kidId: string, name: string) => path.join(kidFolder(kidId), 'material', path.basename(name));

type Pending = Map<string, Uint8Array>;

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
