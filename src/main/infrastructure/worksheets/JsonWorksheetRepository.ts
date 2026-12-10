// JsonWorksheetRepository.ts – The printed worksheets: one JSON file per sheet in worksheets/<id>.json. Inside a
// command the same sheet every time, written when the command succeeds (only the sheets that changed).
import fs from 'node:fs/promises';
import path from 'node:path';

import type { IWorksheetRepository } from '../../application/abstractions/IWorksheetRepository.ts';
import type { DomainEvent } from '../../domain/DomainEvent.ts';
import type { WorksheetRecord } from '../../domain/worksheets/types.ts';
import { Worksheet } from '../../domain/worksheets/Worksheet.ts';
import { kidFolder, readJson, writeJson } from '../persistence/storage.ts';

function worksheetFile(kidId: string, id: string): string {
  if (!/^ws-[a-z0-9-]+$/.test(id)) throw new Error('Invalid worksheet id');
  return path.join(kidFolder(kidId), 'worksheets', id + '.json');
}

export async function readWorksheet(kidId: string, id: string): Promise<WorksheetRecord | null> {
  return readJson<WorksheetRecord | null>(worksheetFile(kidId, id), null);
}

export async function writeWorksheet(kidId: string, sheet: WorksheetRecord): Promise<void> {
  await writeJson(worksheetFile(kidId, sheet.id), sheet);
}

export async function listWorksheets(kidId: string): Promise<WorksheetRecord[]> {
  let names: string[];
  try {
    names = (await fs.readdir(path.join(kidFolder(kidId), 'worksheets'))).filter((n) =>
      /^ws-[a-z0-9-]+\.json$/.test(n),
    );
  } catch {
    return [];
  }
  const list = await Promise.all(names.map((n) => readWorksheet(kidId, n.slice(0, -5)).catch(() => null)));
  return list.filter((w): w is WorksheetRecord => w !== null).sort((a, b) => b.created.localeCompare(a.created));
}

type Tracked = { sheet: Worksheet; saved: string | null };

export class JsonWorksheetRepository implements IWorksheetRepository {
  readonly #sessions = new Map<string, Map<string, Tracked>>();

  begin(kidId: string): void {
    if (this.#sessions.has(kidId)) throw new Error(`A unit of work for ${kidId} is open already`);
    this.#sessions.set(kidId, new Map());
  }

  #open(kidId: string): Map<string, Tracked> {
    const open = this.#sessions.get(kidId);
    if (!open) throw new Error('A worksheet is loaded for a change only inside a command (UnitOfWork)');
    return open;
  }

  async load(kidId: string, sheetId: string): Promise<Worksheet | null> {
    const open = this.#open(kidId);
    const tracked = open.get(sheetId);
    if (tracked) return tracked.sheet;
    const file = await readWorksheet(kidId, sheetId);
    if (!file) return null;
    const sheet = Worksheet.restore(kidId, file);
    open.set(sheetId, { sheet, saved: JSON.stringify(file) });
    return sheet;
  }

  add(sheet: Worksheet): void {
    this.#open(sheet.id).set(sheet.state.id, { sheet, saved: null });
  }

  list(kidId: string): Promise<WorksheetRecord[]> {
    return listWorksheets(kidId);
  }

  pendingEvents(kidId: string): DomainEvent[] {
    return [...(this.#sessions.get(kidId)?.values() ?? [])].flatMap((t) => t.sheet.takeEvents());
  }

  async commit(kidId: string): Promise<void> {
    for (const tracked of this.#sessions.get(kidId)?.values() ?? []) {
      const now = JSON.stringify(tracked.sheet.toFile());
      if (now === tracked.saved) continue;
      await writeWorksheet(kidId, tracked.sheet.toFile());
      tracked.saved = now;
    }
  }

  end(kidId: string): void {
    this.#sessions.delete(kidId);
  }
}
