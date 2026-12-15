import fs from 'node:fs/promises';
import path from 'node:path';

import { MATERIAL_FILE } from '../../../shared/contracts/material.ts';
import type { IPdfPrinter } from '../../application/abstractions/IFiles.ts';
import type { IMaterialStore } from '../../application/abstractions/IMaterialStore.ts';
import type { IUnitOfWorkParticipant } from '../../application/abstractions/IUnitOfWork.ts';
import type { IWorksheetFiles } from '../../application/abstractions/IWorksheetFiles.ts';
import type { DomainEvent } from '../../domain/DomainEvent.ts';
import type { WorksheetRecord } from '../../domain/worksheets/types.ts';
import { kidFolder, writeFileAtomic } from '../persistence/storage.ts';
import { worksheetHtml } from './worksheetHtml.ts';

const folder = (kidId: string) => path.join(kidFolder(kidId), 'worksheets');
export const worksheetPdf = (kidId: string, id: string) => path.join(folder(kidId), id + '.pdf');
const scanFile = (kidId: string, scanName: string) => path.join(folder(kidId), path.basename(scanName));

export async function savedScan(kidId: string, scanName: string): Promise<string | null> {
  const file = scanFile(kidId, scanName);
  try {
    await fs.access(file);
    return file;
  } catch {
    return null;
  }
}

type Pending = Map<string, Uint8Array>;
type Originals = Pick<IMaterialStore, 'original'>;

export class FileWorksheets implements IWorksheetFiles, IUnitOfWorkParticipant {
  private readonly printer: IPdfPrinter;
  private readonly originals: Originals;
  readonly #open = new Map<string, Pending>();

  constructor(printer: IPdfPrinter, originals: Originals) {
    this.printer = printer;
    this.originals = originals;
  }

  begin(kidId: string): void {
    this.#open.set(kidId, new Map());
  }

  #pending(kidId: string): Pending {
    const pending = this.#open.get(kidId);
    if (!pending) throw new Error('A worksheet file is added only inside a command (UnitOfWork)');
    return pending;
  }

  async addPdf(kidId: string, sheet: WorksheetRecord, print: { subjectName: string; minutes?: number }): Promise<void> {
    const pending = this.#pending(kidId);
    const originals = await this.#originals(kidId, sheet);
    const pdf = await this.printer.print(
      worksheetHtml({
        title: sheet.title,
        subject: print.subjectName,
        code: sheet.code,
        tasks: sheet.tasks,
        test: sheet.test,
        minutes: print.minutes,
        originals,
      }),
    );
    pending.set(worksheetPdf(kidId, sheet.id), new Uint8Array(pdf));
  }

  async #originals(kidId: string, sheet: WorksheetRecord): Promise<Map<string, string>> {
    const onlyCrop = sheet.tasks.filter((t) => t.original && !t.representation && !t.graphic);
    const crops = await Promise.all(
      onlyCrop.map(async (t) => [t.id, await this.originals.original(kidId, t.original!)] as const),
    );
    return new Map(crops.filter((c): c is readonly [string, string] => c[1] !== null));
  }

  pdfPath(kidId: string, sheetId: string): string {
    return worksheetPdf(kidId, sheetId);
  }

  addScan(kidId: string, sheetId: string, page: number, { name, bytes }: { name: string; bytes: ArrayBuffer }): string {
    const pending = this.#pending(kidId);
    const ext = MATERIAL_FILE.exec(name)?.[1]?.toLowerCase();
    if (!ext) throw new Error('A returned sheet is a photo or a PDF: ' + name);
    const scanName = sheetId + '-scan' + (page > 1 ? '-' + page : '') + '.' + ext;
    pending.set(scanFile(kidId, scanName), new Uint8Array(bytes.slice(0)));
    return scanName;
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
