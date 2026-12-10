// materialHandlers.test.ts – The material use cases through the real behaviors, against in-memory stand-ins: an upload
// or a text becomes an entry and a running job that Claude starts only after the save, new exercises and a retry are
// queued the same way, a correction tells Ibis only when the kid made it, and approved material moved to another
// subject takes its content and count along.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createMediator, register } from "../src/main/application/behaviors/createMediator.ts";
import { standardBehaviors } from "../src/main/application/behaviors/index.ts";
import { StartQueuedJob } from "../src/main/application/jobs/eventHandlers/StartQueuedJob.ts";
import { AddMaterialTextCommand, AddMaterialTextCommandHandler } from "../src/main/application/material/commands/AddMaterialText.ts";
import { CorrectMaterialCommand, CorrectMaterialCommandHandler } from "../src/main/application/material/commands/CorrectMaterial.ts";
import { MakeExercisesCommand, MakeExercisesCommandHandler } from "../src/main/application/material/commands/MakeExercises.ts";
import { RetryJobCommand, RetryJobCommandHandler } from "../src/main/application/material/commands/RetryJob.ts";
import { UploadMaterialCommand, UploadMaterialCommandHandler } from "../src/main/application/material/commands/UploadMaterial.ts";
import { WithdrawMaterialCommand, WithdrawMaterialCommandHandler } from "../src/main/application/material/commands/WithdrawMaterial.ts";
import type { Subject } from "../src/main/domain/kids/types.ts";
import { TOO_BIG_UPLOAD } from "../src/shared/contracts/material.ts";
import { FakeLocks, RecordingEventLog, TODAY } from "./fakes/goals.ts";
import { materialWorld } from "./fakes/materials.ts";
import { practiceWorld, waitingJob } from "./fakes/practice.ts";
import { topic } from "./fakes/topics.ts";

const KID = "kim";

function world() {
  const w = practiceWorld();
  const mw = materialWorld(w);
  const events = new RecordingEventLog();
  const started: string[] = [];
  const order: string[] = [];
  const commit = w.jobs.commit.bind(w.jobs);
  w.jobs.commit = async (kidId: string) => { order.push("commit"); await commit(kidId); };
  const jobs = { start: (_kidId: string, jobId: string) => { order.push("start"); started.push(jobId); } };
  const d = mw.materialDeps;
  const mediator = createMediator(
    [
      register(UploadMaterialCommand, new UploadMaterialCommandHandler(d)),
      register(AddMaterialTextCommand, new AddMaterialTextCommandHandler(d)),
      register(MakeExercisesCommand, new MakeExercisesCommandHandler(d)),
      register(RetryJobCommand, new RetryJobCommandHandler(d)),
      register(CorrectMaterialCommand, new CorrectMaterialCommandHandler(d)),
      register(WithdrawMaterialCommand, new WithdrawMaterialCommandHandler(d)),
    ],
    standardBehaviors({
      logger: { debug: () => {}, error: () => {} }, actor: w.actor, folder: { missing: false, moving: false }, locks: new FakeLocks(),
      participants: [w.subjects, w.topics, w.goals, w.progress, mw.materials, w.jobs, w.practices], events,
      eventHandlers: [...w.eventHandlers, new StartQueuedJob(jobs, { news() {} })],
    }),
  );
  w.topics.topics.push(topic("tp-a"));
  const raised = () => events.written.flatMap((e) => e.events.map((x) => x.type));
  return { w, mw, mediator, events, raised, started, order };
}

test("an upload keeps its limits and messages, and its files go when the material cannot be made", async () => {
  const { mw, mediator, started } = world();
  const file = (size: number) => ({ name: "seite.jpg", bytes: new ArrayBuffer(size) });
  await assert.rejects(mediator.send(UploadMaterialCommand, { kidId: KID, files: [] }), { message: "Wähl mindestens eine Datei." });
  await assert.rejects(mediator.send(UploadMaterialCommand, { kidId: KID, files: Array.from({ length: 21 }, () => file(1)) }), { message: "Höchstens 20 Dateien auf einmal." });
  await assert.rejects(mediator.send(UploadMaterialCommand, { kidId: KID, files: Array.from({ length: 5 }, () => file(24_000_000)) }), { message: TOO_BIG_UPLOAD });
  await assert.rejects(mediator.send(UploadMaterialCommand, { kidId: KID, files: [file(10)], context: { subjectId: "weg" } }), /Fach gibt es nicht mehr/);
  assert.equal(mw.store.removedUploads, 1);
  assert.deepEqual([mw.materials.files.length, started.length], [0, 0], "nothing is left behind, nothing starts");
});

test("files uploaded together are one entry with one running job, started after the save, with the page's topic", async () => {
  const { w, mw, mediator, started, order } = world();
  await mediator.send(UploadMaterialCommand, { kidId: KID, files: [{ name: "a.jpg", bytes: new ArrayBuffer(4) }, { name: "b.jpg", bytes: new ArrayBuffer(4) }], context: { subjectId: "fr", topicId: "tp-a" } });
  const [entry] = mw.materials.files;
  assert.deepEqual(entry.files, ["1~a.jpg", "2~b.jpg"]);
  const job = w.jobs.files.get(entry.jobId)!;
  assert.deepEqual([job.status, job.materialId, job.subjectId, job.topicId, job.chosen, job.title], ["running", entry.id, "fr", "tp-a", "topic", "a.jpg (+1)"]);
  assert.deepEqual(started, [job.id]);
  assert.deepEqual(order, ["commit", "start"]);
});

test("a text needs 10 to 4000 characters; new exercises tell Ibis; a retry starts only a failed job", async () => {
  const { w, mw, mediator, raised, started } = world();
  await assert.rejects(mediator.send(AddMaterialTextCommand, { kidId: KID, text: "kurz" }), /10/);
  await mediator.send(AddMaterialTextCommand, { kidId: KID, text: "Dezimalzahlen: Zehntel" });
  assert.equal(mw.materials.files[0].text, "Dezimalzahlen: Zehntel");
  await assert.rejects(mediator.send(MakeExercisesCommand, { kidId: KID, subjectId: "fr", topicId: "tp-gone" }), /gibt es nicht mehr/);
  await mediator.send(MakeExercisesCommand, { kidId: KID, subjectId: "fr", topicId: "tp-a" });
  const exercises = [...w.jobs.files.values()].find((j) => j.kind === "exercises")!;
  assert.deepEqual([exercises.status, exercises.topicId, exercises.title], ["running", "tp-a", "Neue Übungen: tp-a"]);
  assert.ok(raised().includes("ExercisesRequested"));
  assert.equal(started.length, 2);
  w.jobs.files.set("job-f", { ...waitingJob("job-f"), status: "failed", error: "kaputt", attempts: 3 });
  w.jobs.files.set("job-w", waitingJob("job-w"));
  await mediator.send(RetryJobCommand, { kidId: KID, jobId: "job-w" });
  await mediator.send(RetryJobCommand, { kidId: KID, jobId: "job-f" });
  assert.deepEqual(started.slice(2), ["job-f"]);
  assert.deepEqual([w.jobs.files.get("job-f")!.status, w.jobs.files.get("job-f")!.attempts, w.jobs.files.get("job-f")!.error], ["running", 0, undefined]);
});

test("a correction tells Ibis only when the kid made it; approved material is for the parents", async () => {
  const { w, mw, mediator, events, raised } = world();
  w.jobs.files.set("job-1", waitingJob("job-1"));
  mw.materials.files.push({ id: "m-1", source: "text", files: [], text: "Familie", jobId: "job-1", created: TODAY });
  const entry = await mediator.send(CorrectMaterialCommand, { kidId: KID, materialId: "m-1", change: { topicName: "Familie" } });
  assert.deepEqual([entry.subject, entry.topicId], ["fr", undefined]);
  assert.equal(w.jobs.files.get("job-1")!.suggestedTopic, "Familie");
  assert.deepEqual(raised(), ["MaterialCorrected"]);
  events.written.length = 0;
  w.actor.parentsOpen = true;
  await mediator.send(CorrectMaterialCommand, { kidId: KID, materialId: "m-1", change: { subject: "fr" } });
  assert.deepEqual(raised(), []);
  w.actor.parentsOpen = false;
  w.jobs.files.set("job-1", { ...w.jobs.files.get("job-1")!, status: "approved", topicId: "tp-a" });
  await assert.rejects(mediator.send(CorrectMaterialCommand, { kidId: KID, materialId: "m-1", change: { subject: "fr" } }), { message: "Nur die Eltern können freigegebenes Material ändern." });
  await assert.rejects(mediator.send(CorrectMaterialCommand, { kidId: KID, materialId: "m-gone", change: {} }), /gibt es nicht mehr/);
});

test("approved material moved to another subject takes its content, count and topic name along", async () => {
  const { w, mw, mediator } = world();
  const subjects: Subject[] = [{ id: "fr", name: "Französisch", color: "#1f4fd1", book: "", level: 1, stumblingBlocks: [], material: 1 }, { id: "ma", name: "Mathe", color: "#b86d22", book: "", level: 1, stumblingBlocks: [], material: 0 }];
  w.record.content.subjects = subjects;
  w.jobs.files.set("job-1", { ...waitingJob("job-1"), status: "approved", topicId: "tp-a" });
  mw.materials.files.push({ id: "m-1", source: "text", files: [], text: "Familie", jobId: "job-1", created: TODAY });
  w.actor.parentsOpen = true;
  const entry = await mediator.send(CorrectMaterialCommand, { kidId: KID, materialId: "m-1", change: { subject: "ma" } });
  const made = w.topics.topics.find((t) => t.subject === "ma")!;
  assert.deepEqual([entry.subject, entry.topicId, made.name], ["ma", made.id, "tp-a"]);
  assert.deepEqual(mw.store.moved, [{ materialId: "m-1", to: { subjectId: "ma", topicId: made.id } }]);
  const counts = Object.fromEntries((w.record.content.subjects as Subject[]).map((s) => [s.id, s.material]));
  assert.deepEqual([counts.fr, counts.ma], [0, 1]);
});

test("withdrawn material leaves practising and its job is rejected; an entry without its job just goes", async () => {
  const { w, mw, mediator } = world();
  w.jobs.files.set("job-1", { ...waitingJob("job-1"), status: "approved", topicId: "tp-a" });
  mw.materials.files.push({ id: "m-1", source: "text", files: [], text: "Familie", jobId: "job-1", created: TODAY });
  mw.materials.files.push({ id: "m-2", source: "text", files: [], text: "Weg", jobId: "job-gone", created: TODAY });
  await assert.rejects(mediator.send(WithdrawMaterialCommand, { kidId: KID, materialId: "m-1" }), /Eltern/);
  w.actor.parentsOpen = true;
  await mediator.send(WithdrawMaterialCommand, { kidId: KID, materialId: "m-1" });
  await mediator.send(WithdrawMaterialCommand, { kidId: KID, materialId: "m-2" });
  assert.deepEqual(mw.store.removed, ["m-1", "m-2"]);
  assert.equal(w.jobs.files.get("job-1")!.status, "rejected");
  assert.deepEqual(mw.materials.files.map((e) => e.id), ["m-1"]);
});
