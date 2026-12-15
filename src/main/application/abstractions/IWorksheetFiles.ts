import type { WorksheetRecord } from '../../domain/worksheets/types.ts';

// Why add, not save: the PDF and the photo are written when the command saves, so a failed command leaves no file.
export interface IWorksheetFiles {
  addPdf(kidId: string, sheet: WorksheetRecord, print: { subjectName: string; minutes?: number }): Promise<void>;
  pdfPath(kidId: string, sheetId: string): string;
  addScan(kidId: string, sheetId: string, page: number, upload: { name: string; bytes: ArrayBuffer }): string;
}
