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
