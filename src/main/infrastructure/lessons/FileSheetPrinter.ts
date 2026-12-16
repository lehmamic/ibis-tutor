import path from 'node:path';

import type { GlossaryPageView, ReferenceView } from '../../../shared/views/lessons.ts';
import type { IPdfPrinter, PrintOptions } from '../../application/abstractions/IFiles.ts';
import type { ISheetPrinter } from '../../application/abstractions/ISheetPrinter.ts';
import type { IUnitOfWorkParticipant } from '../../application/abstractions/IUnitOfWork.ts';
import type { DomainEvent } from '../../domain/DomainEvent.ts';
import { kidFolder, writeFileAtomic } from '../persistence/storage.ts';
import { glossaryHtml, referenceHtml } from './sheetHtml.ts';

const printFile = (kidId: string, name: string) =>
  path.join(kidFolder(kidId), 'prints', name.replace(/[^\w-]/g, '-') + '.pdf');

type Pending = Map<string, Uint8Array>;

// Why one file per sheet that each print overwrites: the PDF is only a copy for paper; the data stays in the JSON files.
export class FileSheetPrinter implements ISheetPrinter, IUnitOfWorkParticipant {
  private readonly printer: IPdfPrinter;
  readonly #open = new Map<string, Pending>();

  constructor(printer: IPdfPrinter) {
    this.printer = printer;
  }

  begin(kidId: string): void {
    this.#open.set(kidId, new Map());
  }

  printReference(kidId: string, sheet: ReferenceView): Promise<string> {
    return this.#add(kidId, printFile(kidId, `spickzettel-${sheet.topicId}`), referenceHtml(sheet), { onePage: true });
  }

  printGlossary(kidId: string, glossary: GlossaryPageView): Promise<string> {
    return this.#add(kidId, printFile(kidId, `glossar-${glossary.subjectId}`), glossaryHtml(glossary));
  }

  async #add(kidId: string, file: string, html: string, options: PrintOptions = {}): Promise<string> {
    const pending = this.#open.get(kidId);
    if (!pending) throw new Error('A print is added only inside a command (UnitOfWork)');
    pending.set(file, new Uint8Array(await this.printer.print(html, options)));
    return file;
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
