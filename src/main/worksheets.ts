// worksheets.ts – Worksheets to print, as a step of the plan.
//
// A worksheet is saved (worksheets/<id>.json) with exactly the tasks on it, plus the PDF.
// It has a short code. When the kid gives the sheet back as a photo, Ibis checks it against these tasks.
// Tasks are approved tasks, or variants of them that makeVariant checked (same rules as in a practice).

import fs from "node:fs/promises";
import path from "node:path";
import { kidFolder, readKidFile } from "./storage.ts";
import { listWorksheets, newId, writeWorksheet } from "./learning.ts";
import { makeVariant, type VariantInput } from "./clean.ts";
import { pickTasks } from "../shared/content.ts";
import { worksheetHtml } from "../shared/worksheet.ts";
import type { Task, WorksheetRecord } from "../shared/types.ts";

export type Print = (html: string) => Promise<Buffer>;
export type NewWorksheet = { subject: string; title: string; stepId?: string; goalId?: string; test?: boolean; minutes?: number; taskIds: string[]; variants?: (VariantInput & { baseTaskId: string })[] };

const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no I, O, 0, 1: they look alike in handwriting
const MIN_TASKS = 4, MAX_TASKS = 20;

async function newCode(kidId: string): Promise<string> {
  const used = new Set((await listWorksheets(kidId)).map((w) => w.code));
  for (let i = 0; i < 1000; i++) {
    const code = Array.from({ length: 3 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join("");
    if (!used.has(code)) return code;
  }
  throw new Error("No free worksheet code");
}

export const worksheetPdf = (kidId: string, id: string) => path.join(kidFolder(kidId), "worksheets", id + ".pdf");

export async function createWorksheet(kidId: string, input: NewWorksheet, print: Print): Promise<WorksheetRecord> {
  const subjects = await readKidFile(kidId, "subjects.json", []);
  const subject = subjects.find((s) => s.id === input.subject);
  if (!subject) throw new Error("Unknown subject: " + input.subject);
  const all = (await readKidFile(kidId, "tasks.json", [])).filter((t) => t.subject === subject.id);
  const tasks: Task[] = [];
  for (const id of input.taskIds || []) {
    const t = all.find((x) => x.id === id);
    if (!t) throw new Error("Unknown task: " + id + ". Use ids from list_tasks.");
    tasks.push(t);
  }
  for (const [i, v] of (input.variants || []).entries()) {
    const base = all.find((x) => x.id === v.baseTaskId);
    if (!base) throw new Error("A variant needs an approved task as its base: " + v.baseTaskId);
    tasks.push({ ...makeVariant(base, v), id: base.id + "~w" + (i + 1), subject: subject.id });
  }
  if (tasks.length < MIN_TASKS || tasks.length > MAX_TASKS) throw new Error(`A worksheet has ${MIN_TASKS} to ${MAX_TASKS} tasks (now ${tasks.length}).`);
  const sheet: WorksheetRecord = {
    id: newId("ws"), code: await newCode(kidId), subject: subject.id, goalId: input.goalId, stepId: input.stepId,
    title: String(input.title || "").trim().slice(0, 80) || subject.name, test: !!input.test, tasks, created: new Date().toISOString(), status: "created",
  };
  const pdf = await print(worksheetHtml({ title: sheet.title, subject: subject.name, code: sheet.code, tasks, test: sheet.test, minutes: input.minutes }));
  await fs.mkdir(path.dirname(worksheetPdf(kidId, sheet.id)), { recursive: true });
  await fs.writeFile(worksheetPdf(kidId, sheet.id), pdf);
  await writeWorksheet(kidId, sheet);
  return sheet;
}

// Without Ibis: pick tasks by the fixed rule, around the subject's level and the step's focus.
export async function fallbackWorksheet(kidId: string, input: { stepId?: string; subjectId?: string }, print: Print): Promise<WorksheetRecord> {
  const step = input.stepId ? (await readKidFile(kidId, "plan.json", [])).find((s) => s.id === input.stepId) : undefined;
  if (input.stepId && !step) throw new Error("Unknown step: " + input.stepId);
  const subjectId = step?.subject ?? input.subjectId;
  const subject = (await readKidFile(kidId, "subjects.json", [])).find((s) => s.id === subjectId);
  if (!subject) throw new Error("Unknown subject");
  let pool = (await readKidFile(kidId, "tasks.json", [])).filter((t) => t.subject === subject.id);
  const focus = (step?.focus || []).map((f) => f.toLowerCase());
  const focused = pool.filter((t) => focus.some((f) => t.topic.toLowerCase().includes(f) || f.includes(t.topic.toLowerCase())));
  if (focused.length >= MIN_TASKS) pool = focused;
  if (pool.length < MIN_TASKS) throw new Error("Für ein Arbeitsblatt gibt es noch zu wenig Aufgaben. Lade zuerst Material hoch.");
  const chosen = pickTasks(pool, subject.level, step?.kind === "practiceTest" ? 12 : 10);
  return createWorksheet(kidId, {
    subject: subject.id, title: step?.title || subject.name, stepId: step?.id, goalId: step?.goalId,
    test: step?.kind === "practiceTest", minutes: step?.minutes, taskIds: chosen.map((t) => t.id),
  }, print);
}
