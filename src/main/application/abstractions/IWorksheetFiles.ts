import type { WorksheetRecord } from '../../domain/worksheets/types.ts';

export interface IWorksheetFiles {
  savePdf(kidId: string, sheet: WorksheetRecord, print: { subjectName: string; minutes?: number }): Promise<void>;
  pdfPath(kidId: string, sheetId: string): string;
  scanName(sheetId: string, uploadedName: string): string;
  saveScan(kidId: string, scanName: string, bytes: ArrayBuffer): Promise<void>;
}
