import type { WorksheetRecord } from '../../domain/worksheets/types.ts';
import type { WorksheetPrintView } from '../worksheets/worksheetView.ts';

// Why add, not save: the PDF and the photo are written when the command saves, so a failed command leaves no file.
export interface IWorksheetFiles {
  addPdf(kidId: string, sheet: WorksheetRecord, view: WorksheetPrintView): Promise<void>;
  pdfPath(kidId: string, sheetId: string): string;
  addScan(kidId: string, sheetId: string, page: number, upload: { name: string; bytes: ArrayBuffer }): string;
}
