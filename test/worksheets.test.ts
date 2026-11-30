// worksheets.test.ts – Worksheets are made from approved tasks, saved with a code, and printed without a name.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { Task } from "../src/shared/types.ts";

const home = await fs.mkdtemp(path.join(os.tmpdir(), "ibis-sheets-"));
process.env.IBIS_HOME = home; // must be set before storage.ts is loaded
const storage = await import("../src/main/storage.ts");
const sheets = await import("../src/main/worksheets.ts");
const { worksheetHtml } = await import("../src/shared/worksheet.ts");

const KID = "kim-sheets";
const task = (i: number, over: Partial<Task> = {}): Task => ({ id: "t-" + i, subject: "ma", topic: i % 2 ? "Nachbarzahlen" : "Stellenwerte", level: 2, kind: "number", question: ["Was kommt nach ", { big: String(i * 100 - 1) }, "?"], solutions: [String(i * 100)], explain: "plus 1", hint: "Zähl weiter", ...over });
const prints: string[] = [];
const print = async (html: string) => { prints.push(html); return Buffer.from("%PDF"); };

await storage.writeKidFile(KID, "profile.json", { id: KID, nickname: "Kimberly", avatar: "🦉", age: 11, grade: "", goal: "", maxMinutes: 40, freeDays: [], stars: 0, streak: 0, lastDay: null, badges: [], created: "2026-01-01" });
await storage.writeKidFile(KID, "subjects.json", [{ id: "ma", name: "Mathe", color: "#b86d22", book: "", level: 2, stumblingBlocks: [], material: 0 }]);
await storage.writeKidFile(KID, "tasks.json", Array.from({ length: 12 }, (_, i) => task(i + 1)));

test("a worksheet needs 4 to 20 approved tasks of the subject", async () => {
  await assert.rejects(sheets.createWorksheet(KID, { subject: "ma", title: "Blatt", taskIds: ["t-1", "t-2", "t-3", "nope"] }, print), /Unknown task/);
  await assert.rejects(sheets.createWorksheet(KID, { subject: "ma", title: "Blatt", taskIds: ["t-1", "t-2"] }, print), /4 to 20/);
});

test("a worksheet is saved with a code, printed without the name, and variants are checked", async () => {
  const sheet = await sheets.createWorksheet(KID, {
    subject: "ma", title: "Nachbarzahlen", taskIds: ["t-1", "t-2", "t-3"],
    variants: [{ baseTaskId: "t-1", question: ["Was kommt nach ", { big: "799" }, "?"], solutions: ["800"], hint: "", explain: "plus 1" }],
  }, print);
  assert.match(sheet.code, /^[A-HJ-NP-Z2-9]{3}$/);
  assert.equal(sheet.tasks.length, 4);
  assert.equal((await storage.readJson<{ code: string } | null>(path.join(storage.kidFolder(KID), "worksheets", sheet.id + ".json"), null))?.code, sheet.code);
  await fs.access(path.join(storage.kidFolder(KID), "worksheets", sheet.id + ".pdf"));
  const html = prints.at(-1)!;
  assert.ok(html.includes(sheet.code));
  assert.ok(!html.includes("Kimberly"));
  await assert.rejects(sheets.createWorksheet(KID, { subject: "ma", title: "x", taskIds: ["t-1", "t-2", "t-3"], variants: [{ baseTaskId: "t-1", question: ["?"], solutions: [], hint: "", explain: "" }] }, print), /Invalid variant/);
});

test("codes stay unique", async () => {
  const codes = new Set<string>();
  for (let i = 0; i < 50; i++) codes.add((await sheets.createWorksheet(KID, { subject: "ma", title: "B" + i, taskIds: ["t-1", "t-2", "t-3", "t-4"] }, print)).code);
  assert.equal(codes.size, 50);
});

test("a practice test sheet has no hints and shows the time", () => {
  const html = worksheetHtml({ title: "Probe", subject: "Mathe", code: "ABC", test: true, minutes: 20, tasks: [task(1), task(2), task(3), task(4)] });
  assert.ok(!html.includes("Zähl weiter"));
  assert.ok(!html.includes("Wie sicher"));
  assert.match(html, /Ziel: 20 Min/);
  assert.match(html, /Probeprüfung/);
});

test("without Ibis, a sheet for a plan step is picked by the fixed rule", async () => {
  await storage.writeKidFile(KID, "plan.json", [{ id: "s-1", subject: "ma", date: "2026-12-01", minutes: 15, kind: "worksheet", title: "Blatt", focus: ["Stellenwerte"], status: "open" }]);
  const sheet = await sheets.fallbackWorksheet(KID, { stepId: "s-1" }, print);
  assert.equal(sheet.stepId, "s-1");
  assert.ok(sheet.tasks.length >= 4);
  assert.ok(sheet.tasks.every((t) => t.topic === "Stellenwerte"));
});

// ---------- Giving a sheet back ----------
const check = await import("../src/main/worksheetCheck.ts");
const jobs = await import("../src/main/jobs.ts");

async function sheetWithTasks() {
  await storage.writeKidFile(KID, "tasks.json", [
    ...Array.from({ length: 12 }, (_, i) => task(i + 1)),
    { id: "w-1", subject: "ma", topic: "Wörter", level: 1, kind: "word", question: ["Schwester"], solutions: ["la sœur"], explain: "", hint: "" },
    { id: "c-1", subject: "ma", topic: "Wahl", level: 1, kind: "choice", question: ["Welche?"], choices: ["mon", "ma", "mes"], solutions: ["mes"], explain: "", hint: "" },
  ]);
  return sheets.createWorksheet(KID, { subject: "ma", title: "Zurück", taskIds: ["t-1", "t-2", "w-1", "c-1"] }, print);
}

test("mergeCheck uses the stored solutions and ignores numbers that do not exist", async () => {
  const sheet = await sheetWithTasks();
  const items = check.mergeCheck(sheet, { code: sheet.code.toLowerCase(), items: [
    { n: 0, read: "x" }, { n: 1, read: "100" }, { n: 2, read: "2,00" }, { n: 3, read: "la soeur" }, { n: 4, read: "ma", unsure: true }, { n: 9, read: "1" },
  ] });
  assert.deepEqual(items.map((i) => i.n), [1, 2, 3, 4]);
  assert.deepEqual(items.map((i) => i.correct), [true, false, true, null]);
  assert.throws(() => check.mergeCheck(sheet, { code: "ZZZ", items: [] }), /passt nicht zu Blatt/);
  // a task the kid left empty is wrong, not unsure
  assert.equal(check.mergeCheck(sheet, { code: sheet.code, items: [{ n: 1, read: "" }] })[0].correct, false);
});

test("a checked sheet counts like a practice, without the unsure items, and ticks off its step", async () => {
  const sheet = await sheetWithTasks();
  await storage.writeKidFile(KID, "plan.json", [{ id: "s-ws", subject: "ma", date: "2026-12-01", minutes: 15, kind: "worksheet", title: "Blatt", focus: [], status: "open" }]);
  sheet.stepId = "s-ws";
  const items = check.mergeCheck(sheet, { code: sheet.code, items: [{ n: 1, read: "100" }, { n: 2, read: "7" }, { n: 3, read: "?", unsure: true }, { n: 4, read: "mes" }] });
  await check.applyCheck(KID, sheet, items);
  const [saved] = await storage.recentSessions(KID);
  assert.equal(saved.mode, "worksheet");
  assert.equal(saved.worksheetId, sheet.id);
  assert.equal(saved.total, 3);
  assert.equal(saved.correct, 2);
  const step = (await storage.readKidFile(KID, "plan.json", []))[0];
  assert.equal(step.status, "done");
  assert.deepEqual([step.result?.right, step.result?.total], [2, 3]);
  // later the kid tells Ibis what was written at task 3
  await check.clarifyItem(KID, sheet.id, 3, true);
  const [after] = await storage.recentSessions(KID);
  assert.equal(after.total, 4);
  assert.equal(after.correct, 3);
  await assert.rejects(check.clarifyItem(KID, sheet.id, 1, false), /not unsure/);
});

test("a check that was interrupted is started again at the next start", async () => {
  const sheet = await sheetWithTasks();
  sheet.status = "returned";
  sheet.scan = sheet.id + "-scan.jpg"; // the photo is missing: the job ends with a clear error instead of hanging
  const { writeWorksheet } = await import("../src/main/learning.ts");
  await writeWorksheet(KID, sheet);
  await storage.writeJson(path.join(storage.kidFolder(KID), "inbox", "job-77.json"), { id: "job-77", kind: "worksheet-check", worksheetId: sheet.id, file: sheet.scan, subjectId: "ma", subject: "Mathe", title: "Blatt " + sheet.code, status: "running", created: new Date().toISOString() });
  assert.ok((await jobs.resumeJobs(() => {})) >= 1);
  await new Promise((r) => setTimeout(r, 50));
  const job = (await jobs.inbox(KID)).find((j) => j.id === "job-77")!;
  assert.equal(job.status, "failed");
  assert.match(job.error!, /Foto/);
});
