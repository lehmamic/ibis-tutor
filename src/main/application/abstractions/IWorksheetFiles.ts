// IWorksheetFiles.ts – The files around a worksheet: its PDF (printed from the sheet), the photo it came back as, and
// the practice session a checked sheet counts as. Written at once (they are no aggregate).
import type { Task } from "../../domain/content/types.ts";
import type { Session, SessionTask } from "../../domain/kids/types.ts";
import type { WorksheetRecord } from "../../domain/worksheets/types.ts";

export interface IWorksheetFiles {
  // The approved tasks of the kid (tasks.json, read only): a sheet is made from them.
  tasks(kidId: string): Promise<Task[]>;
  // Prints the sheet (without the kid's name) and saves the PDF next to it.
  savePdf(kidId: string, sheet: WorksheetRecord, print: { subjectName: string; minutes?: number }): Promise<void>;
  pdfPath(kidId: string, sheetId: string): string;
  // The file name for the photo of the filled-in sheet. A name that is no photo or PDF is an error the kid sees.
  scanName(sheetId: string, uploadedName: string): string;
  saveScan(kidId: string, scanName: string, bytes: ArrayBuffer): Promise<void>;
  // One file per session; returns its name.
  saveSession(kidId: string, session: Session): Promise<string>;
  // An item the kid clarified counts in the session of the sheet. False when that session is gone.
  addToSession(kidId: string, sessionFile: string, task: SessionTask, stars: number): Promise<boolean>;
}
