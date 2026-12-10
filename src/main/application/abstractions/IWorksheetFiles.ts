import type { Task } from '../../domain/content/types.ts';
import type { Session, SessionTask } from '../../domain/kids/types.ts';
import type { WorksheetRecord } from '../../domain/worksheets/types.ts';

export interface IWorksheetFiles {
  tasks(kidId: string): Promise<Task[]>;
  savePdf(kidId: string, sheet: WorksheetRecord, print: { subjectName: string; minutes?: number }): Promise<void>;
  pdfPath(kidId: string, sheetId: string): string;
  scanName(sheetId: string, uploadedName: string): string;
  saveScan(kidId: string, scanName: string, bytes: ArrayBuffer): Promise<void>;
  saveSession(kidId: string, session: Session): Promise<string>;
  addToSession(kidId: string, sessionFile: string, task: SessionTask, stars: number): Promise<boolean>;
}
