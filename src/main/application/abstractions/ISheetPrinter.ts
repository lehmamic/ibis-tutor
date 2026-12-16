import type { GlossaryPageView, ReferenceView } from '../../../shared/views/lessons.ts';

// Why the path back: once the command is saved, the app opens the printed PDF in the system viewer, like a worksheet.
export interface ISheetPrinter {
  printReference(kidId: string, sheet: ReferenceView): Promise<string>;
  printGlossary(kidId: string, glossary: GlossaryPageView): Promise<string>;
}
