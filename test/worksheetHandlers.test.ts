// worksheetHandlers.test.ts – The worksheet use cases through the real behaviors, against in-memory stand-ins: a
// sheet made by the kid or put together by Ibis, given back (its job starts only after the save), checked (it ticks
// off its step and counts the stars) and clarified.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createMediator, register } from "../src/main/application/behaviors/createMediator.ts";
import { standardBehaviors } from "../src/main/application/behaviors/index.ts";
import { StartQueuedJob } from "../src/main/application/jobs/eventHandlers/StartQueuedJob.ts";
import { ClarifyWorksheetItemCommand, ClarifyWorksheetItemCommandHandler } from "../src/main/application/worksheets/commands/ClarifyWorksheetItem.ts";
import { ComposeWorksheetCommand, ComposeWorksheetCommandHandler } from "../src/main/application/worksheets/commands/ComposeWorksheet.ts";
import { CreateWorksheetCommand, CreateWorksheetCommandHandler } from "../src/main/application/worksheets/commands/CreateWorksheet.ts";
import { RecordWorksheetCheckCommand, RecordWorksheetCheckCommandHandler } from "../src/main/application/worksheets/commands/RecordWorksheetCheck.ts";
import { ReturnWorksheetCommand, ReturnWorksheetCommandHandler } from "../src/main/application/worksheets/commands/ReturnWorksheet.ts";
import { FakeLocks, RecordingEventLog, TODAY } from "./fakes/goals.ts";
import { practiceWorld } from "./fakes/practice.ts";
import { topic } from "./fakes/topics.ts";
import { worksheetWorld } from "./fakes/worksheets.ts";

const KID = "kim";

function world() {
  const w = practiceWorld();
  const ws = worksheetWorld(w);
  const events = new RecordingEventLog();
  const started: string[] = [];
  const order: string[] = [];
  const jobs = { start: (_kidId: string, jobId: string) => { order.push("start"); started.push(jobId); } };
  const commit = w.jobs.commit.bind(w.jobs);
  w.jobs.commit = async (kidId: string) => { order.push("commit"); await commit(kidId); };
  const mediator = createMediator(
    [
      register(CreateWorksheetCommand, new CreateWorksheetCommandHandler(ws.worksheetDeps)),
      register(ComposeWorksheetCommand, new ComposeWorksheetCommandHandler(ws.worksheetDeps)),
      register(ReturnWorksheetCommand, new ReturnWorksheetCommandHandler(ws.worksheetDeps)),
      register(RecordWorksheetCheckCommand, new RecordWorksheetCheckCommandHandler(ws.worksheetDeps)),
      register(ClarifyWorksheetItemCommand, new ClarifyWorksheetItemCommandHandler(ws.worksheetDeps)),
    ],
    standardBehaviors({
      logger: { debug: () => {}, error: () => {} }, actor: w.actor, folder: { missing: false, moving: false }, locks: new FakeLocks(),
      participants: [w.subjects, w.topics, w.goals, w.progress, w.jobs, ws.worksheets, w.practices], events,
      eventHandlers: [...w.eventHandlers, new StartQueuedJob(jobs, ws.worksheetDeps.window)],
    }),
  );
  w.topics.topics.push(topic("tp-a"));
  w.goals.seed(KID, {
    goals: [{ id: "g-1", title: "Unité 2", subject: "fr", kind: "topic", topics: [], topicIds: ["tp-a"], status: "active", created: TODAY }],
    plan: [{ id: "s-1", goalId: "g-1", subject: "fr", date: "2026-12-09", minutes: 15, kind: "worksheet", title: "Blatt", focus: [], status: "open" }],
    appointments: [],
  });
  const raised = () => events.written.flatMap((e) => e.events.map((x) => x.type));
  return { w, ws, mediator, events, raised, started, order };
}

test("the kid makes a sheet by the rule: it is saved, its PDF opens, and Ibis hears about it", async () => {
  const { ws, mediator, raised } = world();
  const sheet = await mediator.send(CreateWorksheetCommand, { kidId: KID, stepId: "s-1" });
  assert.equal(sheet.stepId, "s-1");
  assert.ok(ws.worksheets.files.has(sheet.id));
  assert.deepEqual(ws.opened, [sheet.id + ".pdf"]);
  assert.deepEqual(raised(), ["WorksheetMade"]);
});

test("a sheet Ibis puts together is saved without news for Ibis; a wrong task is an error for Ibis and saves nothing", async () => {
  const { w, ws, mediator, raised } = world();
  w.actor.actor = "ibis";
  await assert.rejects(mediator.send(ComposeWorksheetCommand, { kidId: KID, sheet: { subject: "fr", taskIds: ["t-1", "t-2", "t-3", "nope"] } }), /Unknown task: nope/);
  assert.equal(ws.worksheets.files.size, 0);
  const made = await mediator.send(ComposeWorksheetCommand, { kidId: KID, sheet: { stepId: "s-1", taskIds: ["t-1", "t-2", "t-3", "t-4"] } });
  assert.deepEqual([made.tasks, made.opened], [4, true]);
  assert.equal(ws.worksheets.files.get(made.id)?.title, "Blatt");
  assert.deepEqual(raised(), []);
  assert.deepEqual(ws.news, ["plan"]);
});

test("giving a sheet back saves the photo and a running job; Claude starts only after the save, and only once", async () => {
  const { w, ws, mediator, raised, started, order } = world();
  const sheet = await mediator.send(CreateWorksheetCommand, { kidId: KID, subjectId: "fr" });
  order.length = 0;
  assert.equal(await mediator.send(ReturnWorksheetCommand, { kidId: KID, sheetId: sheet.id, file: { name: "Foto.JPG", bytes: new ArrayBuffer(4) } }), true);
  assert.equal(ws.worksheets.files.get(sheet.id)?.status, "returned");
  assert.deepEqual(ws.files.scans, [sheet.id + "-scan.jpg"]);
  const [job] = [...w.jobs.files.values()].filter((j) => j.kind === "worksheet-check");
  assert.deepEqual([job.status, job.worksheetId, job.title], ["running", sheet.id, "Blatt " + sheet.code]);
  assert.deepEqual(started, [job.id]);
  assert.deepEqual(order, ["commit", "start"]);
  await assert.rejects(mediator.send(ReturnWorksheetCommand, { kidId: KID, sheetId: sheet.id, file: { name: "a.jpg", bytes: new ArrayBuffer(4) } }), { message: "Ibis prüft dieses Blatt gerade." });
  assert.equal(started.length, 1);
});

test("a checked free sheet ticks off its step, counts the stars, and a clarified item counts later", async () => {
  const { w, ws, mediator, raised } = world();
  const sheet = await mediator.send(CreateWorksheetCommand, { kidId: KID, goalId: "g-1" });
  assert.equal(sheet.stepId, undefined);
  const items = sheet.tasks.map((_, i) => ({ n: i + 1, read: "x", correct: i === 0 ? null : i % 2 === 1 }));
  w.actor.actor = "app";
  const count = await mediator.send(RecordWorksheetCheckCommand, { kidId: KID, sheetId: sheet.id, items });
  assert.equal(count?.unsure.length, 1);
  const saved = ws.worksheets.files.get(sheet.id)!;
  assert.deepEqual([saved.status, saved.stepId, saved.goalId], ["checked", "s-1", "g-1"]);
  const step = (await w.goals.read(KID)).step("s-1")!.state;
  assert.equal(step.status, "done");
  assert.deepEqual(step.result, { right: count!.right, total: count!.total, worksheetId: sheet.id });
  assert.equal(w.progress.profile.stars, count!.right * 15);
  assert.ok(raised().includes("WorksheetChecked"));
  assert.equal(await mediator.send(RecordWorksheetCheckCommand, { kidId: KID, sheetId: sheet.id, items }), null, "checked once only");

  w.actor.actor = "ibis";
  assert.equal(await mediator.send(ClarifyWorksheetItemCommand, { kidId: KID, worksheetId: sheet.id, n: 1, correct: true }), "Task 1 counts as right now.");
  assert.equal(w.progress.profile.stars, (count!.right + 1) * 15);
  const session = [...ws.files.sessions.values()][0];
  assert.deepEqual([session.total, session.correct], [count!.total + 1, count!.right + 1]);
  await assert.rejects(mediator.send(ClarifyWorksheetItemCommand, { kidId: KID, worksheetId: sheet.id, n: 1, correct: false }), /not unsure/);
});
