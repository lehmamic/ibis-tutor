// worksheetCheck.ts – A filled-in worksheet comes back as a photo. Was it right?
//
//  1. Claude reads the photo (skill ibis:worksheet-check) and only writes down what the kid wrote
//     for each task number. It does not judge.
//  2. mergeCheck compares that with the solutions saved with the sheet (domain/practice/checkAnswer.ts, like in a practice).
//     Where Claude was not sure what was written, the result is "unsure" (null) and Ibis asks the kid.
//  3. applyCheck saves the result like a practice session and ticks off the plan step.
//     A free sheet (made without a step) ticks off the next open step whose scope holds all its tasks (stepForSheet).

import fs from "node:fs/promises";
import path from "node:path";
import * as storage from "../persistence/storage.ts";
import type { IClaudeRunner } from "../../application/abstractions/IClaudeRunner.ts";
import { listWorksheets, readWorksheet, writeWorksheet } from "../events/learning.ts";
import { eventLog } from "../events/JsonlEventLog.ts";
import { mediatorFor } from "../system/mediator.ts";
import { UpdatePlanStepCommand } from "../../application/goals/commands/UpdatePlanStep.ts";
import { checkNumber, checkWord, simplify } from "../../domain/practice/checkAnswer.ts";
import { starsFor } from "../../domain/practice/Practice.ts";
import { inScope, liveScope, oneTopic, practiceScope, sheetTaskTopics, sheetTopic } from "../../../shared/views/topics.ts";
import type { ClaudeAnswer } from "../../../shared/views/setup.ts";
import type { Goal, PlanStep } from "../../../shared/views/goals.ts";
import type { Session, SessionTask } from "../../../shared/views/kids.ts";
import type { Task } from "../../../shared/views/content.ts";
import type { Topic } from "../../../shared/views/topics.ts";
import type { WorksheetItemResult, WorksheetRecord } from "../../../shared/views/worksheets.ts";
import { KidError } from "../../domain/KidError.ts";

const plain = (t: Task) => t.question.map((p) => (typeof p === "string" ? p : p.big)).join("");
const baseId = (t: Task) => t.id.replace(/~w\d+$/, ""); // a variant counts for the task it was made from

function judge(t: Task, read: string): { ok: boolean; tag?: string } {
  if (t.kind === "choice") return { ok: simplify(read) === simplify(t.solutions[0]) };
  if (t.kind === "number") return checkNumber(read, t.solutions[0]);
  return checkWord(read, t.solutions);
}

// Claude's answer + the saved sheet → one result per task. Never trusts the answer blindly.
export function mergeCheck(sheet: WorksheetRecord, answer: unknown): WorksheetItemResult[] {
  const a = (answer && typeof answer === "object" ? answer : {}) as { code?: unknown; items?: unknown };
  if (a.code && String(a.code).trim().toUpperCase() !== sheet.code) throw new KidError(`Das Foto passt nicht zu Blatt ${sheet.code}.`);
  const out = new Map<number, WorksheetItemResult>();
  for (const raw of Array.isArray(a.items) ? a.items : []) {
    const n = Number((raw as { n?: unknown })?.n);
    if (!Number.isInteger(n) || n < 1 || n > sheet.tasks.length || out.has(n)) continue;
    const read = String((raw as { read?: unknown }).read ?? "").trim().slice(0, 120);
    const unsure = (raw as { unsure?: unknown }).unsure === true;
    if (unsure) { out.set(n, { n, read, correct: null }); continue; }
    if (!read) { out.set(n, { n, read, correct: false, tag: "leer" }); continue; } // left empty = not right
    const r = judge(sheet.tasks[n - 1], read);
    out.set(n, { n, read, correct: r.ok, ...(r.ok || !r.tag ? {} : { tag: r.tag }) });
  }
  if (!out.size) throw new KidError("Auf dem Foto konnte Ibis keine Antworten lesen. Mach bitte ein schärferes Foto vom ganzen Blatt.");
  // A task number Claude did not report is unsure (not dropped): Ibis asks the kid about it.
  for (let n = 1; n <= sheet.tasks.length; n++) if (!out.has(n)) out.set(n, { n, read: "", correct: null });
  return [...out.values()].sort((x, y) => x.n - y.n);
}

// The check did not work (wrong sheet, unreadable photo, no Claude): the kid may give the sheet back again.
export async function checkFailed(kidId: string, sheetId: string, error: string): Promise<void> {
  const sheet = await storage.locked(storage.sheetLock(kidId, sheetId), async () => {
    const sheet = await readWorksheet(kidId, sheetId);
    if (!sheet || sheet.status === "checked") return null;
    sheet.status = "created";
    delete sheet.scan;
    await writeWorksheet(kidId, sheet);
    return sheet;
  });
  if (!sheet) return;
  await eventLog.tell(kidId, { type: "WorksheetCheckFailed", sheetId: sheet.id, code: sheet.code, error });
}

function sessionTasks(sheet: WorksheetRecord, items: WorksheetItemResult[]): SessionTask[] {
  return items.filter((i) => i.correct !== null).map((i) => {
    const t = sheet.tasks[i.n - 1];
    return { topic: t.topic, level: t.level, correct: !!i.correct, attempts: 1, tag: i.correct ? undefined : i.tag || t.topic, taskId: baseId(t) };
  });
}

// A free sheet: which open plan step does it do? The next open step whose scope (shared/topics.ts, practiceScope)
// holds all of its tasks; steps that already have their own sheet do not count. The narrowest scope wins (a step on
// the sheet's one topic before a step over the goal's topics before a step over the whole subject), then the
// earliest date (late steps first). One rule for every sheet: made on the topic page, on the goal card or by Ibis.
// kid: what the scopes and the sheet's tasks are read from now (topics.json, goals.json, tasks.json).
export function stepForSheet(sheet: WorksheetRecord, plan: PlanStep[], sheets: WorksheetRecord[], kid: { topics: Topic[]; goals: Goal[]; tasks: Task[] }): PlanStep | undefined {
  const { topics: allTopics, goals } = kid;
  const taskTopics = sheetTaskTopics(sheet, kid.tasks); // the topics its tasks have now, not when it was printed
  const taken = new Set(sheets.filter((w) => w.id !== sheet.id && w.stepId).map((w) => w.stepId));
  const kinds: PlanStep["kind"][] = sheet.test ? ["practiceTest"] : ["practice", "review", "worksheet"];
  const scopeOf = (s: PlanStep) => practiceScope(allTopics, s, goals.find((g) => g.id === s.goalId));
  const width = (s: PlanStep) => scopeOf(s).length || Infinity;
  return plan
    .filter((s) => s.status === "open" && s.subject === sheet.subject && kinds.includes(s.kind) && !taken.has(s.id) && (!sheet.goalId || s.goalId === sheet.goalId))
    .filter((s) => taskTopics.every((id) => inScope(allTopics, scopeOf(s), id)))
    // A step over the whole subject (its goal has no topics) names no topic: a sheet of one topic does it only when
    // it was made for its goal; a sheet from a topic page does not count for it.
    .filter((s) => scopeOf(s).length > 0 || !oneTopic(allTopics, taskTopics) || sheet.goalId === s.goalId)
    .sort((a, b) => width(a) - width(b) || a.date.localeCompare(b.date))[0];
}

// Saves the result: the sheet, a session (stars, stumbling blocks), and the plan step.
export async function applyCheck(kidId: string, sheet: WorksheetRecord, items: WorksheetItemResult[]): Promise<{ right: number; total: number; unsure: number }> {
  let matched: { id: string; title: string } | undefined;
  const topics = await storage.readKidFile(kidId, "topics.json", []);
  if (!sheet.stepId) {
    const step = stepForSheet(sheet, await storage.readKidFile(kidId, "plan.json", []), await listWorksheets(kidId),
      { topics, goals: await storage.readKidFile(kidId, "goals.json", []), tasks: await storage.readKidFile(kidId, "tasks.json", []) });
    if (step) {
      sheet.stepId = step.id;
      sheet.goalId ??= step.goalId;
      matched = { id: step.id, title: step.title };
    }
  }
  const topic = sheetTopic(topics, sheet, await storage.readKidFile(kidId, "tasks.json", [])); // the session counts for the sheet's topic (shared/topics.ts)
  const tasks = sessionTasks(sheet, items);
  const right = tasks.filter((t) => t.correct).length;
  const session: Session = {
    subject: sheet.subject, mode: sheet.test ? "practiceTest" : "worksheet", date: new Date().toISOString(), total: tasks.length, correct: right,
    stars: right * starsFor(1), tasks, worksheetId: sheet.id, ...(topic ? { topicId: topic.id } : {}), ...(sheet.goalId ? { goalId: sheet.goalId } : {}), ...(sheet.stepId ? { stepId: sheet.stepId } : {}),
  };
  const { file } = await storage.recordSessionFile(kidId, session);
  Object.assign(sheet, { status: "checked", check: items, sessionFile: file });
  await writeWorksheet(kidId, sheet);
  if (sheet.stepId) await mediatorFor("app").send(UpdatePlanStepCommand, { kidId, stepId: sheet.stepId, status: "done", result: { right, total: tasks.length, worksheetId: sheet.id } }).catch(() => {});
  const unsure = items.filter((i) => i.correct === null);
  await eventLog.tell(kidId, { type: "WorksheetChecked", sheetId: sheet.id, code: sheet.code, right, total: tasks.length, unsure: unsure.map((u) => u.n), ...(matched ? { step: matched } : {}) });
  return { right, total: tasks.length, unsure: unsure.length };
}

// The kid told Ibis what was written where the photo was unclear. The item now counts.
export function clarifyItem(kidId: string, sheetId: string, n: number, correct: boolean): Promise<string> {
  return storage.locked(storage.sheetLock(kidId, sheetId), () => clarify(kidId, sheetId, n, correct)); // Claude may call this twice at once
}

async function clarify(kidId: string, sheetId: string, n: number, correct: boolean): Promise<string> {
  const sheet = await readWorksheet(kidId, sheetId) as (WorksheetRecord & { sessionFile?: string }) | null;
  if (!sheet || sheet.status !== "checked") throw new Error("Unknown or unchecked worksheet: " + sheetId);
  const item = sheet.check?.find((i) => i.n === n);
  if (!item || item.correct !== null) throw new Error(`Task ${n} is not unsure.`);
  item.correct = correct;
  await writeWorksheet(kidId, sheet);
  if (sheet.sessionFile) {
    const file = storage.sessionPath(kidId, sheet.sessionFile);
    const session = await storage.readJson<Session | null>(file, null);
    if (session) {
      const t = sheet.tasks[n - 1];
      session.tasks.push({ topic: t.topic, level: t.level, correct, attempts: 1, tag: correct ? undefined : t.topic, taskId: baseId(t) });
      session.total++;
      if (correct) { session.correct++; session.stars += starsFor(1); await storage.addStars(kidId, { stars: starsFor(1), total: 0, correct: 0 }); }
      await storage.writeJson(file, session);
    }
  }
  return `Task ${n} counts as ${correct ? "right" : "wrong"} now.`;
}

// ---------- The Claude part (run as a resumable job, see infrastructure/jobs/JobRunner.ts) ----------
export async function readScan(kidId: string, sheet: WorksheetRecord, claude: IClaudeRunner): Promise<ClaudeAnswer> {
  if (!sheet.scan) throw new KidError("Zu diesem Blatt gibt es noch kein Foto.");
  const scan = path.join(storage.kidFolder(kidId), "worksheets", path.basename(sheet.scan));
  try { await fs.access(scan); } catch { throw new KidError("Das Foto des Blatts ist nicht mehr da. Gib das Blatt bitte nochmals zurück."); }
  const instructions = "You check a filled-in worksheet of a Swiss primary school kid for the app Ibis Tutor. Use the skill «ibis:worksheet-check». " +
    "Read the photo and write down, for each task number, exactly what the kid wrote. Do not judge and do not correct. " +
    "Never copy names or other private details. Answer with JSON only, in the format of the skill.";
  const tasks = sheet.tasks.map((t, i) => ({ n: i + 1, question: plain(t), kind: t.kind, ...(t.choices ? { choices: t.choices } : {}) }));
  const prompt = JSON.stringify({ sheetCode: sheet.code, title: sheet.title, file: "worksheets/" + path.basename(scan), tasks });
  return claude.ask({ instructions, prompt, folder: storage.kidFolder(kidId), tools: ["Read", "Skill"] });
}
