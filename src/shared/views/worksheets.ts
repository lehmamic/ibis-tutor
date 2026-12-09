// worksheets.ts – Printed worksheets and their check as the window shows them (worksheets/<id>.json).
import type { Task } from "./content.ts";
import type { SubjectId } from "./kids.ts";

// ---------- Worksheets ----------
// A printed sheet is saved, so a photo of the filled-in sheet can be checked against exactly these tasks.
export type WorksheetItemResult = { n: number; read: string; correct: boolean | null; tag?: string }; // null = not sure

export type WorksheetRecord = {
  id: string;
  code: string;             // short code printed on the sheet, e.g. "A7K"
  subject: SubjectId;
  goalId?: string;
  stepId?: string;
  title: string;
  focus?: string[];         // the topics the sheet is about (missing or empty = mixed)
  topicId?: string;         // a sheet made for one topic (topics.json)
  test: boolean;            // a practice test (no hints)
  tasks: Task[];
  created: string;
  status: "created" | "returned" | "checked";
  scan?: string;            // file name of the photo of the filled-in sheet
  check?: WorksheetItemResult[];
  sessionFile?: string;     // the session the check was saved as
};
