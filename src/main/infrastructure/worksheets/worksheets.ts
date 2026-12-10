// worksheets.ts – Worksheets to print: for any practice step of the plan, or freely for a goal (one topic or mixed).
//
// A worksheet is saved (worksheets/<id>.json) with exactly the tasks on it, plus the PDF.
// It has a short code. When the kid gives the sheet back as a photo, Ibis checks it against these tasks.
// Tasks are approved tasks, or variants of them that makeVariant checked (same rules as in a practice).

import fs from "node:fs/promises";
import path from "node:path";
import { FSYNC, kidFolder, readKidFile } from "../persistence/storage.ts";
import { listWorksheets, writeWorksheet } from "./JsonWorksheetRepository.ts";
import { newId } from "../system/ids.ts";
import { makeVariant, type VariantInput } from "../claude/clean.ts";
import { pickTasks } from "../../application/content/pick.ts";
import { readTopics } from "../content/topics.ts";
import { canonicalTopic, inScope, liveScope, oneTopic, practiceScope, sameTopic, scopeEnough, scopeItems } from "../../../shared/views/topics.ts";
import { MIN_SHEET_TASKS } from "../../../shared/views/topics.ts";
import { worksheetHtml } from "./worksheetHtml.ts";
import type { Task } from "../../domain/content/types.ts";
import type { WorksheetRecord } from "../../domain/worksheets/types.ts";
import { KidError } from "../../domain/KidError.ts";

export type Print = (html: string) => Promise<Buffer>;
export type NewWorksheet = { subject: string; title: string; stepId?: string; goalId?: string; topicId?: string; wholeSubject?: boolean; focus?: string[]; test?: boolean; minutes?: number; taskIds: string[]; variants?: (VariantInput & { baseTaskId: string })[] };

const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no I, O, 0, 1: they look alike in handwriting
const MIN_TASKS = MIN_SHEET_TASKS, MAX_TASKS = 20;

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
    tasks.push({ ...makeVariant(base, v), id: base.id + "~w" + (i + 1), subject: subject.id, ...(base.topicId ? { topicId: base.topicId } : {}) }); // a variant is of its base's topic
  }
  if (tasks.length < MIN_TASKS || tasks.length > MAX_TASKS) throw new Error(`A worksheet has ${MIN_TASKS} to ${MAX_TASKS} tasks (now ${tasks.length}).`);
  const topics = await readTopics(kidId);
  // A sheet for a step or a goal holds only tasks of its scope (shared/topics.ts, practiceScope), whoever picks
  // them; a variant counts as its base. wholeSubject: the kid chose the whole subject, because the scope has too little.
  const step = input.stepId ? (await readKidFile(kidId, "plan.json", [])).find((s) => s.id === input.stepId) : undefined;
  if (input.stepId && !step) throw new Error("Unknown step: " + input.stepId);
  const goalId = step?.goalId ?? input.goalId;
  const goal = goalId ? (await readKidFile(kidId, "goals.json", [])).find((g) => g.id === goalId) : undefined;
  if (goalId && goal?.subject !== subject.id) throw new Error(`Goal ${goalId} is not a goal of subject ${subject.id}. Use a goalId from get_overview.`); // only Ibis can pass a wrong one
  const outer = input.wholeSubject ? [] : practiceScope(topics, step, goal);
  const of = step ? `Step ${step.id}` : goal ? `Goal ${goal.id}` : `Subject ${subject.id}`;
  // The topic given (only Ibis passes one that can be wrong; the app passes checked ones): a live topic of this
  // subject inside the step's or goal's scope (a merged id leads on). The errors are for Ibis.
  const given = input.topicId ? canonicalTopic(topics, input.topicId) : undefined;
  if (input.topicId && (!given || given.subject !== subject.id)) throw new Error(`Unknown topic ${input.topicId} for subject ${subject.id}. Use a topic id of this subject from get_overview, or leave topicId out.`);
  if (given && !inScope(topics, outer, given.id)) throw new Error(`${of} practises the topics [${outer.join(", ")}], not ${given.id}. Leave topicId out or use one of them.`);
  // A free sheet on a topic holds only that topic's tasks: what it says it is about is its scope.
  const scope = given && !step ? [given.id] : outer;
  const outside = tasks.filter((t) => !inScope(topics, scope, all.find((x) => x.id === t.id.replace(/~w\d+$/, ""))?.topicId)).map((t) => t.id);
  if (outside.length) throw new Error(`${of} practises the topics [${scope.join(", ")}]: use only their tasks (list_tasks with stepId, or with topicId). Not in them: ${outside.join(", ")}.`);
  // The sheet's topic: the one topic of its scope (so a sheet and its step never disagree), else the one all its tasks come from.
  const topic = scope.length === 1 ? canonicalTopic(topics, scope[0]) : oneTopic(topics, tasks.map((t) => t.topicId));
  const sheet: WorksheetRecord = {
    // widened to the whole subject by the kid: it counts for no goal, as a widened practice (the step still links it)
    id: newId("ws"), code: await newCode(kidId), subject: subject.id, goalId: input.wholeSubject ? undefined : goalId, stepId: input.stepId, ...(topic ? { topicId: topic.id } : {}),
    title: String(input.title || "").trim().slice(0, 80) || subject.name,
    ...(input.focus?.length ? { focus: input.focus.map((f) => String(f).trim().slice(0, 60)).filter(Boolean).slice(0, 10) } : {}), test: !!input.test, tasks, created: new Date().toISOString(), status: "created",
  };
  const pdf = await print(worksheetHtml({ title: sheet.title, subject: subject.name, code: sheet.code, tasks, test: sheet.test, minutes: input.minutes }));
  await fs.mkdir(path.dirname(worksheetPdf(kidId, sheet.id)), { recursive: true });
  await fs.writeFile(worksheetPdf(kidId, sheet.id), pdf, { flush: FSYNC });
  await writeWorksheet(kidId, sheet);
  return sheet;
}

// Does a task fit one of these topics? (Topics of goals and tasks are written by different people: compare loosely.)
export const fitsTopic = (topic: string, focus: string[]): boolean => {
  const t = topic.toLowerCase();
  return focus.some((f) => { const x = f.toLowerCase(); return !!x && (t.includes(x) || x.includes(t)); });
};

// Without Ibis: pick tasks by the fixed rule, around the subject's level, inside the scope (shared/topics.ts).
//   stepId   → for this plan step (its topic, else its goal's topics; its focus first; a practice test gets more tasks)
//   goalId   → a free sheet for a goal, mixed over the goal's topics (with topicId: on one of them)
//   topicId  → only the tasks of one topic (topics.json), mixed over its tags
//   subjectId → mixed over the whole subject
// wholeSubject: the kid chose the whole subject this once, because the scope has too few tasks.
export async function fallbackWorksheet(kidId: string, input: { stepId?: string; subjectId?: string; goalId?: string; topicId?: string; wholeSubject?: boolean }, print: Print): Promise<WorksheetRecord> {
  if (input.topicId && !input.stepId) return topicWorksheet(kidId, input.topicId, print, input.goalId);
  const step = input.stepId ? (await readKidFile(kidId, "plan.json", [])).find((s) => s.id === input.stepId) : undefined;
  if (input.stepId && !step) throw new Error("Unknown step: " + input.stepId);
  const goalId = step?.goalId ?? input.goalId;
  const goal = goalId ? (await readKidFile(kidId, "goals.json", [])).find((g) => g.id === goalId) : undefined;
  if (input.goalId && !step && !goal) throw new Error("Unknown goal: " + input.goalId);
  const subjectId = step?.subject ?? goal?.subject ?? input.subjectId;
  const subject = (await readKidFile(kidId, "subjects.json", [])).find((s) => s.id === subjectId);
  if (!subject) throw new Error("Unknown subject");
  const topics = await readTopics(kidId);
  const scope = input.wholeSubject ? [] : practiceScope(topics, step, goal);
  let pool = scopeItems(topics, subject.id, scope, await readKidFile(kidId, "tasks.json", []));
  if (!scopeEnough("sheet", pool.length, 0)) throw new KidError(scope.length
    ? `Zu «${scope.map((id) => topics.find((t) => t.id === id)?.name).join(", ")}» gibt es noch zu wenig Aufgaben für ein Blatt.`
    : "Für ein Arbeitsblatt gibt es noch zu wenig Aufgaben. Lade zuerst Material hoch.");
  const focused = pool.filter((t) => fitsTopic(t.topic, step?.focus ?? [])); // the step's focus first, when it is enough for a sheet
  if (focused.length >= MIN_TASKS) pool = focused;
  const chosen = pickTasks(pool, subject.level, step?.kind === "practiceTest" ? 12 : 10);
  const title = step?.title || (goal ? "Gemischt: " + goal.title : subject.name);
  return createWorksheet(kidId, {
    subject: subject.id, title, stepId: step?.id, goalId: goal?.id, focus: step?.focus, wholeSubject: input.wholeSubject,
    test: step?.kind === "practiceTest", minutes: step?.minutes, taskIds: chosen.map((t) => t.id),
  }, print);
}

// A sheet from the tasks of one topic, around the subject's level.
async function topicWorksheet(kidId: string, topicId: string, print: Print, goalId?: string): Promise<WorksheetRecord> {
  const topics = await readTopics(kidId);
  const topic = canonicalTopic(topics, topicId); // a merged topic leads to the one that took over
  if (!topic) throw new KidError("Dieses Thema gibt es nicht mehr. Lade die Seite neu.");
  const subject = (await readKidFile(kidId, "subjects.json", [])).find((s) => s.id === topic.subject);
  if (!subject) throw new KidError("Das Fach dieses Themas gibt es nicht mehr.");
  const goal = goalId ? (await readKidFile(kidId, "goals.json", [])).find((g) => g.id === goalId) : undefined;
  if (goalId && (!goal || goal.subject !== subject.id)) throw new KidError("Dieses Lernziel gibt es nicht mehr. Lade die Seite neu.");
  if (goal && !inScope(topics, goal.topicIds ?? [], topic.id)) throw new KidError(`«${topic.name}» gehört nicht zu diesem Lernziel. Füg es beim Ziel unter «Themen» hinzu.`);
  const pool = (await readKidFile(kidId, "tasks.json", [])).filter((t) => t.subject === subject.id && sameTopic(topics, t.topicId, topic.id));
  if (!scopeEnough("sheet", pool.length, 0)) throw new KidError(`Zu «${topic.name}» gibt es noch zu wenig Aufgaben für ein Blatt. Lade mehr Material hoch.`);
  const chosen = pickTasks(pool, subject.level, 10);
  return createWorksheet(kidId, {
    subject: subject.id, title: topic.name, topicId: topic.id, ...(goal ? { goalId: goal.id } : {}), focus: [...new Set(chosen.map((t) => t.topic))], taskIds: chosen.map((t) => t.id),
  }, print);
}
