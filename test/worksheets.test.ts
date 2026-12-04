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

test("a sheet whose tasks (and their variants) all come from one topic is a sheet of that topic", async () => {
  const before = await storage.readKidFile(KID, "tasks.json", []);
  await storage.writeKidFile(KID, "topics.json", [{ id: "tp-n", subject: "ma", name: "Nachbarzahlen", status: "active", created: "2026-11-01" }]);
  await storage.writeKidFile(KID, "tasks.json", before.map((t) => (["t-1", "t-3", "t-5"].includes(t.id) ? { ...t, topicId: "tp-n" } : t)));
  const variant = { baseTaskId: "t-1", question: ["Was kommt nach ", { big: "799" }, "?"], solutions: ["800"], hint: "", explain: "plus 1" };
  const one = await sheets.createWorksheet(KID, { subject: "ma", title: "x", taskIds: ["t-1", "t-3", "t-5"], variants: [variant] }, print);
  assert.equal(one.topicId, "tp-n");
  assert.equal(one.tasks.at(-1)!.topicId, "tp-n", "a variant keeps its base's topic");
  const mixed = await sheets.createWorksheet(KID, { subject: "ma", title: "x", taskIds: ["t-1", "t-2", "t-3", "t-5"] }, print);
  assert.equal(mixed.topicId, undefined, "a task without that topic makes the sheet mixed");
  await storage.writeKidFile(KID, "tasks.json", before);
  await storage.writeKidFile(KID, "topics.json", []);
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

test("a free sheet for a goal: one topic, or mixed over the goal's topics", async () => {
  await storage.writeKidFile(KID, "goals.json", [{ id: "g-1", kind: "exam", subject: "ma", title: "Zahlen bis 1000", targetDate: "2026-12-20", topics: ["Nachbarzahlen", "Stellenwerte"], status: "active", created: "2026-11-01" }]);
  const one = await sheets.fallbackWorksheet(KID, { goalId: "g-1", topic: "Nachbarzahlen" }, print);
  assert.equal(one.goalId, "g-1");
  assert.equal(one.stepId, undefined);
  assert.deepEqual(one.focus, ["Nachbarzahlen"]);
  assert.equal(one.title, "Nachbarzahlen");
  assert.ok(one.tasks.every((t) => t.topic === "Nachbarzahlen"));
  const mixed = await sheets.fallbackWorksheet(KID, { goalId: "g-1" }, print);
  assert.equal(mixed.focus, undefined);
  assert.equal(mixed.title, "Gemischt: Zahlen bis 1000");
  assert.equal(new Set(mixed.tasks.map((t) => t.topic)).size, 2);
  await assert.rejects(sheets.fallbackWorksheet(KID, { goalId: "g-1", topic: "Brüche" }, print), /zu wenig Aufgaben/);
  await assert.rejects(sheets.fallbackWorksheet(KID, { goalId: "nope" }, print), /Unknown goal/);
});

test("a practice step can be done on paper: the sheet takes the step's focus", async () => {
  await storage.writeKidFile(KID, "plan.json", [{ id: "s-p", goalId: "g-1", subject: "ma", date: "2026-12-02", minutes: 15, kind: "practice", title: "Nachbarzahlen üben", focus: ["Nachbarzahlen"], status: "open" }]);
  const sheet = await sheets.fallbackWorksheet(KID, { stepId: "s-p" }, print);
  assert.equal(sheet.stepId, "s-p");
  assert.equal(sheet.goalId, "g-1");
  assert.equal(sheet.test, false);
  assert.deepEqual(sheet.focus, ["Nachbarzahlen"]);
});

test("a step on a topic: its sheet takes only that topic's tasks, or the whole subject when there are too few", async () => {
  const tasks = await storage.readKidFile(KID, "tasks.json", []);
  await storage.writeKidFile(KID, "topics.json", [{ id: "tp-z", subject: "ma", name: "Zahlen", status: "active", created: "2026-12-01" }]);
  await storage.writeKidFile(KID, "tasks.json", tasks.map((t, i) => (i < 5 ? { ...t, topicId: "tp-z" } : t)));
  await storage.writeKidFile(KID, "plan.json", [{ id: "s-z", subject: "ma", date: "2026-12-02", minutes: 15, kind: "worksheet", title: "Zahlen", focus: [], topicId: "tp-z", status: "open" }]);
  const sheet = await sheets.fallbackWorksheet(KID, { stepId: "s-z" }, print);
  assert.equal(sheet.topicId, "tp-z");
  assert.deepEqual(sheet.tasks.map((t) => t.id).sort(), ["t-1", "t-2", "t-3", "t-4", "t-5"]);
  // Ibis picks the tasks itself: the same rule holds, tasks of another topic are refused
  await assert.rejects(sheets.createWorksheet(KID, { subject: "ma", title: "x", stepId: "s-z", taskIds: ["t-1", "t-2", "t-3", "t-9"] }, print), /practises the topics \[tp-z\].*t-9/);
  assert.equal((await sheets.createWorksheet(KID, { subject: "ma", title: "x", stepId: "s-z", taskIds: ["t-1", "t-2", "t-3", "t-4"] }, print)).topicId, "tp-z");
  // the sheet of a step is of the step's topic: another topicId is refused, an unknown one too (errors for Ibis)
  await storage.writeKidFile(KID, "topics.json", [{ id: "tp-z", subject: "ma", name: "Zahlen", status: "active", created: "2026-12-01" }, { id: "tp-y", subject: "ma", name: "Andere", status: "active", created: "2026-12-01" }]);
  await assert.rejects(sheets.createWorksheet(KID, { subject: "ma", title: "x", stepId: "s-z", topicId: "tp-y", taskIds: ["t-1", "t-2", "t-3", "t-4"] }, print), /Step s-z practises the topics \[tp-z\], not tp-y/);
  await assert.rejects(sheets.createWorksheet(KID, { subject: "ma", title: "x", topicId: "tp-nope", taskIds: ["t-1", "t-2", "t-3", "t-4"] }, print), /Unknown topic tp-nope for subject ma/);
  await storage.writeKidFile(KID, "tasks.json", tasks.map((t, i) => (i < 2 ? { ...t, topicId: "tp-z" } : t)));
  const wide = await sheets.fallbackWorksheet(KID, { stepId: "s-z" }, print);
  assert.equal(wide.topicId, undefined);
  assert.ok(wide.tasks.length > 2);
  // a free sheet of a goal on one of its topics keeps the goal
  await storage.writeKidFile(KID, "tasks.json", tasks.map((t, i) => (i < 5 ? { ...t, topicId: "tp-z" } : t)));
  const free = await sheets.fallbackWorksheet(KID, { goalId: "g-1", topicId: "tp-z" }, print);
  assert.equal(free.goalId, "g-1");
  assert.equal(free.topicId, "tp-z");
  await storage.writeKidFile(KID, "tasks.json", tasks);
  await storage.writeKidFile(KID, "topics.json", []);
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
  // waits for the job instead of a fixed time: the CI machine can be slow
  for (let i = 0; i < 100 && (await jobs.inbox(KID)).find((j) => j.id === "job-77")?.status === "running"; i++) await new Promise((r) => setTimeout(r, 20));
  const job = (await jobs.inbox(KID)).find((j) => j.id === "job-77")!;
  assert.equal(job.status, "failed");
  assert.match(job.error!, /Foto/);
});

test("stepForSheet: a free sheet does the next open step that practises the same", async () => {
  const step = (id: string, over: Record<string, unknown> = {}) => ({ id, goalId: "g-1", subject: "ma", date: "2026-12-05", minutes: 15, kind: "practice", title: id, focus: [] as string[], status: "open", ...over }) as import("../src/shared/types.ts").PlanStep;
  const topicSheet = { id: "ws-a", code: "AAA", subject: "ma", goalId: "g-1", title: "x", focus: ["Nachbarzahlen"], test: false, tasks: [task(1), task(3), task(5), task(7)], created: "", status: "checked" } as import("../src/shared/types.ts").WorksheetRecord;
  const mixedSheet = { ...topicSheet, id: "ws-b", focus: undefined, tasks: [task(1), task(2), task(3), task(4)] };
  const plan = [
    step("later", { focus: ["Nachbarzahlen"], date: "2026-12-09" }),
    step("mixed", { kind: "review", date: "2026-12-03" }),
    step("other", { focus: ["Stellenwerte"], date: "2026-12-01" }),
    step("done", { focus: ["Nachbarzahlen"], date: "2026-11-20", status: "done" }),
    step("taken", { focus: ["nachbarzahlen bis 1000"], date: "2026-11-25" }),
    step("test", { kind: "practiceTest", date: "2026-11-21" }),
    step("otherGoal", { goalId: "g-2", focus: ["Nachbarzahlen"], date: "2026-11-22" }),
  ];
  const ownSheet = { ...topicSheet, id: "ws-c", stepId: "taken" };
  const topics = [{ id: "tp-z", subject: "ma", name: "Runden", status: "active" as const, created: "2026-11-01" }, { id: "tp-old", subject: "ma", name: "Runden alt", status: "active" as const, created: "2026-11-01", mergedInto: "tp-z" }];
  assert.equal(check.stepForSheet(topicSheet, plan, [ownSheet], topics)?.id, "later");
  assert.equal(check.stepForSheet(topicSheet, plan, [], topics)?.id, "taken"); // loose topic match, earliest first
  assert.equal(check.stepForSheet(mixedSheet, plan, [ownSheet], topics)?.id, "mixed");
  assert.equal(check.stepForSheet({ ...topicSheet, focus: ["Brüche"], tasks: [task(1)] }, plan.filter((s) => s.focus.length), [ownSheet], topics), undefined);
  assert.equal(check.stepForSheet({ ...mixedSheet, test: true }, plan, [], topics)?.id, "test");
  // a sheet of one topic (topics.json) does the step on that topic first, even a later one with another focus
  const onTopic = [...plan, step("topicStep", { topicId: "tp-z", focus: ["Runden"], date: "2026-12-10" })];
  assert.equal(check.stepForSheet({ ...topicSheet, topicId: "tp-z" }, onTopic, [], topics)?.id, "topicStep");
  // a sheet made before its topic was merged still does the step on the topic it went into
  assert.equal(check.stepForSheet({ ...topicSheet, topicId: "tp-old" }, onTopic, [], topics)?.id, "topicStep");
  // a sheet of one topic never does a step on another topic, even when their free-text focus matches
  const otherTopics = [...topics, { id: "tp-y", subject: "ma", name: "Brüche", status: "active" as const, created: "2026-11-01" }];
  const onOther = [step("yStep", { topicId: "tp-y", focus: topicSheet.focus ?? [], date: "2026-11-20" })];
  assert.equal(check.stepForSheet({ ...topicSheet, topicId: "tp-z" }, onOther, [], otherTopics), undefined);
  assert.equal(check.stepForSheet(mixedSheet, onOther, [], otherTopics), undefined, "a step on a topic is done only by a sheet of that topic");
  // a sheet from an older version without topicId: its topic is the one all its tasks come from
  const fromTasks = { ...mixedSheet, tasks: mixedSheet.tasks.map((t) => ({ ...t, topicId: "tp-y" })) };
  assert.equal(check.stepForSheet(fromTasks, onOther, [], otherTopics)?.id, "yStep");
});

test("a free sheet that comes back checked ticks off the matching step", async () => {
  await storage.writeKidFile(KID, "plan.json", [
    { id: "s-free", goalId: "g-1", subject: "ma", date: "2026-12-04", minutes: 15, kind: "practice", title: "Nachbarzahlen", focus: ["Nachbarzahlen"], status: "open" },
  ]);
  const sheet = await sheets.fallbackWorksheet(KID, { goalId: "g-1", topic: "Nachbarzahlen" }, print);
  const items = check.mergeCheck(sheet, { code: sheet.code, items: sheet.tasks.map((t, i) => ({ n: i + 1, read: i ? t.solutions[0] : "0" })) });
  await check.applyCheck(KID, sheet, items);
  const step = (await storage.readKidFile(KID, "plan.json", []))[0];
  assert.equal(step.status, "done");
  assert.equal(step.result?.worksheetId, sheet.id);
  assert.equal(step.result?.right, sheet.tasks.length - 1);
  const [saved] = await storage.recentSessions(KID);
  assert.equal(saved.stepId, "s-free");
  assert.equal(saved.goalId, "g-1");
  assert.equal(saved.tasks.filter((t) => !t.correct).length, 1); // the mistake counts as a stumbling block
  const { readWorksheet } = await import("../src/main/learning.ts");
  assert.equal((await readWorksheet(KID, sheet.id))?.stepId, "s-free");
});

test("a goal with topics: its mixed sheet and the practice of its mixed steps stay inside them", async () => {
  const tasks = await storage.readKidFile(KID, "tasks.json", []);
  const topicsFile = [{ id: "tp-z", subject: "ma", name: "Zahlen", status: "active" as const, created: "2026-12-01" }, { id: "tp-y", subject: "ma", name: "Andere", status: "active" as const, created: "2026-12-01" }];
  await storage.writeKidFile(KID, "topics.json", topicsFile);
  await storage.writeKidFile(KID, "tasks.json", tasks.map((t, i) => ({ ...t, topicId: i < 6 ? "tp-z" : "tp-y" })));
  const goals = await storage.readKidFile(KID, "goals.json", []);
  await storage.writeKidFile(KID, "goals.json", [{ id: "g-z", subject: "ma", kind: "topic", title: "Zahlen", topics: [], topicIds: ["tp-z"], status: "active", created: "2026-12-01" }]);
  const step = { id: "s-gz", goalId: "g-z", subject: "ma", date: "2026-12-02", minutes: 15, kind: "practice" as const, title: "Zahlen", focus: [], topicId: "tp-z", status: "open" as const };
  await storage.writeKidFile(KID, "plan.json", [step]);

  // «Gemischt» from the goal card: only the goal's topic, so the sheet is of that topic and does the topic step
  const mixed = await sheets.fallbackWorksheet(KID, { goalId: "g-z" }, print);
  assert.ok(mixed.tasks.every((t) => t.topicId === "tp-z"));
  assert.equal(mixed.topicId, "tp-z");
  assert.equal(check.stepForSheet(mixed, [step], [mixed], topicsFile)?.id, "s-gz");
  // Ibis makes a free sheet for the goal: tasks outside its topics are refused
  await assert.rejects(sheets.createWorksheet(KID, { subject: "ma", title: "x", goalId: "g-z", taskIds: ["t-1", "t-2", "t-3", "t-12"] }, print), /Goal g-z practises the topics \[tp-z\].*t-12/);

  // a mixed step of a goal over two topics: Ibis practises both of them
  const { stepTopics } = await import("../src/main/topics.ts");
  await storage.writeKidFile(KID, "goals.json", [{ id: "g-z", subject: "ma", kind: "topic", title: "Zahlen", topics: [], topicIds: ["tp-z", "tp-y"], status: "active", created: "2026-12-01" }]);
  assert.deepEqual(await stepTopics(KID, { ...step, topicId: undefined }), ["tp-z", "tp-y"]);
  assert.deepEqual(await stepTopics(KID, step), ["tp-z"]);
  await storage.writeKidFile(KID, "goals.json", goals);
  await storage.writeKidFile(KID, "tasks.json", tasks);
  await storage.writeKidFile(KID, "plan.json", []);
});
