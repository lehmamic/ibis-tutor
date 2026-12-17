import type { WorksheetRecord } from '../../domain/worksheets/types.ts';
import type { WorksheetPrintView } from '../worksheets/worksheetView.ts';

export type SheetPart = 'sheet' | 'solutions';
export const SHEET_PARTS: readonly SheetPart[] = ['sheet', 'solutions'];

// Why add, not save: the PDFs and the photos are written or removed when the command saves, so a failed command changes no file.
export interface IWorksheetFiles {
  addPdf(kidId: string, sheet: WorksheetRecord, view: WorksheetPrintView, parts?: readonly SheetPart[]): Promise<void>;
  pdfPath(kidId: string, sheetId: string, part?: SheetPart): string;
  hasPdf(kidId: string, sheetId: string, part: SheetPart): Promise<boolean>;
  addScan(kidId: string, sheetId: string, page: number, upload: { name: string; bytes: ArrayBuffer }): string;
  scanPath(kidId: string, scan: string): string;
  scanPicture(kidId: string, scan: string): Promise<string | null>;
  removeScans(kidId: string, scans: readonly string[]): void;
  removeAll(kidId: string, sheet: WorksheetRecord): void;
}
