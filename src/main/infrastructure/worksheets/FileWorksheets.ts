import fs from 'node:fs/promises';
import path from 'node:path';

import { MATERIAL_FILE } from '../../../shared/contracts/material.ts';
import type { IPdfPrinter } from '../../application/abstractions/IFiles.ts';
import type { IMaterialStore } from '../../application/abstractions/IMaterialStore.ts';
import type { IPictureScaler } from '../../application/abstractions/IPictureScaler.ts';
import type { IUnitOfWorkParticipant } from '../../application/abstractions/IUnitOfWork.ts';
import { type IWorksheetFiles, SHEET_PARTS, type SheetPart } from '../../application/abstractions/IWorksheetFiles.ts';
import type { WorksheetPrintView } from '../../application/worksheets/worksheetView.ts';
import type { DomainEvent } from '../../domain/DomainEvent.ts';
import type { WorksheetRecord } from '../../domain/worksheets/types.ts';
import { kidFolder, writeFileAtomic } from '../persistence/storage.ts';
import { sheetHtml, solutionsHtml } from './worksheetHtml.ts';

const folder = (kidId: string) => path.join(kidFolder(kidId), 'worksheets');
export const worksheetPdf = (kidId: string, id: string, part: SheetPart = 'sheet') =>
  path.join(folder(kidId), id + (part === 'solutions' ? '-solutions' : '') + '.pdf');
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

const PICTURE_TYPES = new Set(['jpg', 'jpeg', 'png']);
const PICTURE_MAX_SIDE = 1600;
const PICTURE_MAX_BYTES = 25_000_000;

type Pending = Map<string, Uint8Array | null>;
type Originals = Pick<IMaterialStore, 'original'>;

export class FileWorksheets implements IWorksheetFiles, IUnitOfWorkParticipant {
  private readonly printer: IPdfPrinter;
  private readonly originals: Originals;
  private readonly pictures: IPictureScaler;
  readonly #open = new Map<string, Pending>();

  constructor(printer: IPdfPrinter, originals: Originals, pictures: IPictureScaler) {
    this.printer = printer;
    this.originals = originals;
    this.pictures = pictures;
  }

  begin(kidId: string): void {
    this.#open.set(kidId, new Map());
  }

  #pending(kidId: string): Pending {
    const pending = this.#open.get(kidId);
    if (!pending) throw new Error('A worksheet file is added only inside a command (UnitOfWork)');
    return pending;
  }

  async addPdf(
    kidId: string,
    sheet: WorksheetRecord,
    view: WorksheetPrintView,
    parts: readonly SheetPart[] = SHEET_PARTS,
  ): Promise<void> {
    const pending = this.#pending(kidId);
    const originals = parts.includes('sheet') ? await this.#originals(kidId, view) : new Map<string, string>();
    for (const part of parts) {
      const html = part === 'sheet' ? sheetHtml(view, originals) : solutionsHtml(view);
      pending.set(worksheetPdf(kidId, sheet.id, part), new Uint8Array(await this.printer.print(html)));
    }
  }

  async #originals(kidId: string, view: WorksheetPrintView): Promise<Map<string, string>> {
    const crops = await Promise.all(
      view.items.flatMap(({ taskId, figure }) =>
        figure.kind === 'original'
          ? [(async () => [taskId, await this.originals.original(kidId, figure.file)] as const)()]
          : [],
      ),
    );
    return new Map(crops.filter((c): c is readonly [string, string] => c[1] !== null));
  }

  pdfPath(kidId: string, sheetId: string, part: SheetPart = 'sheet'): string {
    return worksheetPdf(kidId, sheetId, part);
  }

  async hasPdf(kidId: string, sheetId: string, part: SheetPart): Promise<boolean> {
    const file = worksheetPdf(kidId, sheetId, part);
    if (this.#open.get(kidId)?.get(file)) return true;
    return (await savedScan(kidId, path.basename(file))) !== null;
  }

  scanPath(kidId: string, scan: string): string {
    return scanFile(kidId, scan);
  }

  async scanPicture(kidId: string, scan: string): Promise<string | null> {
    if (!PICTURE_TYPES.has(path.extname(scan).slice(1).toLowerCase())) return null;
    const file = await savedScan(kidId, scan);
    if (!file || (await fs.stat(file)).size > PICTURE_MAX_BYTES) return null;
    return this.pictures.scale(file, PICTURE_MAX_SIDE);
  }

  removeScans(kidId: string, scans: readonly string[]): void {
    const pending = this.#pending(kidId);
    for (const scan of scans) pending.set(scanFile(kidId, scan), null);
  }

  removeAll(kidId: string, sheet: WorksheetRecord): void {
    const pending = this.#pending(kidId);
    for (const part of SHEET_PARTS) pending.set(worksheetPdf(kidId, sheet.id, part), null);
    this.removeScans(kidId, [...(sheet.scans ?? []), ...(sheet.adding ?? [])]);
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
    for (const [file, bytes] of pending) {
      if (bytes) await writeFileAtomic(file, bytes);
      else await fs.rm(file, { force: true });
    }
    pending.clear();
  }

  end(kidId: string): void {
    this.#open.delete(kidId);
  }
}
