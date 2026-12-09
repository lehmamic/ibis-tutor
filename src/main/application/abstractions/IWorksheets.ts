// IWorksheets.ts – Printed worksheets (worksheets/): a sheet by the fixed rule, the list, its PDF, and an item the
// photo left unsure that the kid told Ibis about.
import type { WorksheetRecord } from "../../../shared/views/worksheets.ts";

export type SheetFor = { stepId?: string; subjectId?: string; goalId?: string; topicId?: string; wholeSubject: boolean };

export interface IWorksheets {
  fallback(kidId: string, input: SheetFor): Promise<WorksheetRecord>;
  list(kidId: string): Promise<WorksheetRecord[]>;
  pdf(kidId: string, sheetId: string): string;
  clarify(kidId: string, sheetId: string, n: number, correct: boolean): Promise<string>;
}
