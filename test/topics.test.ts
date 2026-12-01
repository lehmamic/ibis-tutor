// topics.test.ts – Topics of a subject: approved material gets one, the kid renames, merges and moves.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { Job, MaterialResult } from "../src/shared/types.ts";

const home = await fs.mkdtemp(path.join(os.tmpdir(), "ibis-topics-"));
process.env.IBIS_HOME = home; // must be set before storage.ts is loaded
const storage = await import("../src/main/storage.ts");
const jobs = await import("../src/main/jobs.ts");
const material = await import("../src/main/material.ts");
const topics = await import("../src/main/topics.ts");

const KID = "kim-topics";
const result: MaterialResult = {
  summary: "", kind: "textbook", words: [{ question: "die Mutter", answer: "la mère" }], stumblingBlocks: [], goals: [],
  tasks: [{ topic: "Familie", level: 1, kind: "word", question: ["die Mutter"], solutions: ["la mère"], explain: "", hint: "" }],
};
const inboxFile = (id: string) => path.join(storage.kidFolder(KID), "inbox", id + ".json");

async function setUp() {
  await fs.rm(storage.kidFolder(KID), { recursive: true, force: true });
  await storage.writeKidFile(KID, "profile.json", { id: KID, nickname: "Kim", avatar: "🦉", age: 11, grade: "", goal: "", maxMinutes: 40, freeDays: [], stars: 0, streak: 0, lastDay: null, badges: [], created: "2026-01-01" });
  await storage.writeKidFile(KID, "subjects.json", [{ id: "fr", name: "Französisch", color: "#1f4fd1", book: "", level: 2, stumblingBlocks: [], material: 0 },
    { id: "ma", name: "Mathe", color: "#b86d22", book: "", level: 2, stumblingBlocks: [], material: 0 }]);
}
async function waitingJob(id: string, over: Partial<Job> = {}): Promise<string> {
  const entry = await material.addEntry(KID, { source: "text", text: "Familie" }, id);
  await storage.writeJson(inboxFile(id), { id, kind: "material", materialId: entry.id, file: "", text: "Familie", subjectId: "fr", subject: "Französisch", topics: ["Familie"], title: id, status: "waiting", created: new Date().toISOString(), result, ...over });
  await material.updateFromJob(KID, (await jobs.inbox(KID)).find((j) => j.id === id)!);
  return entry.id;
}
const read = <N extends "topics.json" | "tasks.json" | "words.json" | "material.json">(name: N) => storage.readKidFile(KID, name, [] as never);

test("approved material gets the topic Claude suggested, a second one with that name reuses it", async () => {
  await setUp();
  const m1 = await waitingJob("job-1", { suggestedTopic: "Unité 2" });
  await jobs.decide(KID, "job-1", true);
  const list = await read("topics.json");
  assert.equal(list.length, 1);
  assert.deepEqual([list[0].subject, list[0].name, list[0].status, list[0].fromMaterial], ["fr", "Unité 2", "active", true]);
  assert.equal((await read("tasks.json"))[0].topicId, list[0].id);
  assert.equal((await read("words.json"))[0].topicId, list[0].id);
  assert.equal((await read("material.json")).find((e) => e.id === m1)!.topicId, list[0].id);

  await waitingJob("job-2", { suggestedTopic: "unité 2" }); // the same name, other case
  await jobs.decide(KID, "job-2", true);
  assert.equal((await read("topics.json")).length, 1);

  // an existing topic Claude found is kept; without any name the material goes to «Bisheriger Stoff»
  await waitingJob("job-3", { topicId: list[0].id });
  await waitingJob("job-4", { topics: [] });
  await jobs.decide(KID, "job-3", true);
  await jobs.decide(KID, "job-4", true);
  assert.deepEqual((await read("topics.json")).map((t) => t.name), ["Unité 2", topics.DEFAULT_TOPIC]);
});

test("a topic id from another subject is not taken", async () => {
  await setUp();
  const math = await topics.addTopic(KID, "ma", "Brüche");
  await waitingJob("job-1", { topicId: math.id, suggestedTopic: "Unité 3" });
  await jobs.decide(KID, "job-1", true);
  const t = (await read("topics.json")).find((x) => x.subject === "fr")!;
  assert.equal(t.name, "Unité 3");
  assert.equal((await read("tasks.json"))[0].topicId, t.id);
});

test("the kid adds, renames and closes topics; names stay unique per subject", async () => {
  await setUp();
  const a = await topics.addTopic(KID, "ma", "  Dezimal  zahlen ");
  assert.equal(a.name, "Dezimal zahlen");
  await assert.rejects(topics.addTopic(KID, "ma", "dezimal zahlen"), /gibt es schon/);
  await assert.rejects(topics.addTopic(KID, "ma", "  "), /Namen/);
  await assert.rejects(topics.addTopic(KID, "xx", "Brüche"), /Unknown subject/);
  await topics.addTopic(KID, "fr", "Dezimal zahlen"); // another subject may have the same name
  const b = await topics.addTopic(KID, "ma", "Brüche");
  await assert.rejects(topics.updateTopic(KID, b.id, { name: "Dezimal Zahlen" }), /gibt es schon/);
  const done = await topics.updateTopic(KID, a.id, { name: "Dezimalzahlen", status: "done" });
  assert.deepEqual([done.name, done.status], ["Dezimalzahlen", "done"]);
  await assert.rejects(topics.updateTopic(KID, "../x", { name: "x" }), /Invalid topic/);
});

test("moving material moves its words and tasks; merging moves everything and removes the topic", async () => {
  await setUp();
  const m1 = await waitingJob("job-1", { suggestedTopic: "Unité 1" });
  await jobs.decide(KID, "job-1", true);
  const [u1] = await read("topics.json");
  const u2 = await topics.addTopic(KID, "fr", "Unité 2");
  const math = await topics.addTopic(KID, "ma", "Brüche");

  await assert.rejects(topics.moveMaterial(KID, m1, math.id), /anderen Fach/);
  await topics.moveMaterial(KID, m1, u2.id);
  assert.equal((await read("material.json")).find((e) => e.id === m1)!.topicId, u2.id);
  assert.equal((await read("tasks.json"))[0].topicId, u2.id);
  assert.equal((await read("words.json"))[0].topicId, u2.id);
  assert.equal((await jobs.inbox(KID)).find((j) => j.id === "job-1")!.topicId, u2.id);

  await assert.rejects(topics.mergeTopic(KID, u2.id, math.id), /gleichen Fach/);
  await assert.rejects(topics.mergeTopic(KID, u2.id, u2.id), /sich selbst/);
  await topics.mergeTopic(KID, u2.id, u1.id);
  assert.deepEqual((await read("topics.json")).map((t) => t.name).sort(), ["Brüche", "Unité 1"]);
  assert.equal((await read("tasks.json"))[0].topicId, u1.id);
  assert.equal((await read("material.json")).find((e) => e.id === m1)!.topicId, u1.id);
});

test("moving approved material to another subject takes the topic along by name", async () => {
  await setUp();
  const m1 = await waitingJob("job-1", { suggestedTopic: "Zahlen" });
  await jobs.decide(KID, "job-1", true);
  await material.correctMaterial(KID, m1, { subject: "ma" }, true);
  const math = (await read("topics.json")).find((t) => t.subject === "ma")!;
  assert.equal(math.name, "Zahlen");
  assert.equal((await read("tasks.json"))[0].topicId, math.id);
  assert.equal((await read("material.json")).find((e) => e.id === m1)!.topicId, math.id);
});

test("a topic in use by a running job or an open practice is not merged away", async () => {
  await setUp();
  const a = await topics.addTopic(KID, "fr", "Unité 1");
  const b = await topics.addTopic(KID, "fr", "Unité 2");
  await storage.writeJson(inboxFile("job-9"), { id: "job-9", kind: "exercises", file: "", subjectId: "fr", subject: "Französisch", topicId: a.id, title: "x", status: "running", created: new Date().toISOString() });
  await assert.rejects(topics.mergeTopic(KID, a.id, b.id), /arbeitet gerade/);
  await fs.rm(inboxFile("job-9"));
  await storage.writeJson(path.join(storage.kidFolder(KID), "tutor", "current.json"), { subjectId: "fr", topicId: a.id, finished: [], current: null });
  await assert.rejects(topics.mergeTopic(KID, a.id, b.id), /Übung/);
  await fs.rm(path.join(storage.kidFolder(KID), "tutor", "current.json"));
  await topics.mergeTopic(KID, a.id, b.id);
});

test("moving older material also moves the words and tasks linked only by its title", async () => {
  await setUp();
  const m1 = await waitingJob("job-1", { suggestedTopic: "Unité 1" });
  await jobs.decide(KID, "job-1", true);
  const [u1] = await read("topics.json");
  const u2 = await topics.addTopic(KID, "fr", "Unité 2");
  // as before materialId existed: words and tasks know only the source title
  await storage.writeKidFile(KID, "tasks.json", (await read("tasks.json")).map(({ materialId: _, ...t }) => t));
  await storage.writeKidFile(KID, "words.json", (await read("words.json")).map(({ materialId: _, ...w }) => w));
  await topics.moveMaterial(KID, m1, u2.id);
  assert.equal((await read("tasks.json"))[0].topicId, u2.id);
  assert.equal((await read("words.json"))[0].topicId, u2.id);
  assert.notEqual(u1.id, u2.id);
});

test("correcting the subject of approved material without its job moves the entry's topic too", async () => {
  await setUp();
  const m1 = await waitingJob("job-1", { suggestedTopic: "Zahlen" });
  await jobs.decide(KID, "job-1", true);
  await fs.rm(inboxFile("job-1")); // older material: the job file is gone
  await material.correctMaterial(KID, m1, { subject: "ma" }, true);
  const math = (await read("topics.json")).find((t) => t.subject === "ma")!;
  const entry = (await read("material.json")).find((e) => e.id === m1)!;
  assert.equal(entry.subject, "ma");
  assert.equal(entry.topicId, math.id);
});

test("new exercises need a topic that still exists", async () => {
  await setUp();
  const t = await topics.addTopic(KID, "fr", "Unité 2");
  await jobs.checkExercises(KID, "fr", t.id);
  await assert.rejects(jobs.checkExercises(KID, "fr", "tp-gone"), /gibt es nicht mehr/);
  await assert.rejects(jobs.checkExercises(KID, "ma", t.id), /gibt es nicht mehr/);
});

test("no merge while Ibis reads material of the subject, or right after a topic practice started", async () => {
  await setUp();
  const a = await topics.addTopic(KID, "fr", "Unité 1");
  const b = await topics.addTopic(KID, "fr", "Unité 2");
  // material being read: its subject and topic are not known yet
  await storage.writeJson(inboxFile("job-8"), { id: "job-8", kind: "material", file: "x.jpg", subjectId: "", subject: "", title: "x", status: "running", created: new Date().toISOString() });
  await assert.rejects(topics.mergeTopic(KID, a.id, b.id), /arbeitet gerade/);
  await fs.rm(inboxFile("job-8"));
  // a practice on the topic saves itself at once, before the first task
  const { PracticeEpisode } = await import("../src/main/ibis/practice.ts");
  const ep = new PracticeEpisode(KID, "fr", { onView: () => {}, onFinished: () => {} }, { topicId: a.id });
  for (let i = 0; i < 50 && !(await fs.access(path.join(storage.kidFolder(KID), "tutor", "current.json")).then(() => true, () => false)); i++) await new Promise((r) => setTimeout(r, 10));
  await assert.rejects(topics.mergeTopic(KID, a.id, b.id), /Übung/);
  ep.stop();
  await fs.rm(path.join(storage.kidFolder(KID), "tutor"), { recursive: true, force: true });
});

test("new material for a closed topic makes it current again; broken topic entries are left out", async () => {
  await setUp();
  const t = await topics.addTopic(KID, "fr", "Unité 1");
  await topics.updateTopic(KID, t.id, { status: "done" });
  await waitingJob("job-1", { suggestedTopic: "Unité 1" });
  await jobs.decide(KID, "job-1", true);
  assert.equal((await topics.readTopics(KID)).find((x) => x.id === t.id)!.status, "active");

  await storage.writeKidFile(KID, "topics.json", [...(await read("topics.json")), { id: "tp-x", subject: "fr" } as never, null as never]);
  const list = await topics.readTopics(KID);
  assert.deepEqual(list.map((x) => x.id), [t.id]);
});

test("a closed topic Claude picks by id opens again; moving is refused while a practice on the topic is open", async () => {
  await setUp();
  const t = await topics.addTopic(KID, "fr", "Unité 1");
  const u = await topics.addTopic(KID, "fr", "Unité 2");
  await topics.updateTopic(KID, t.id, { status: "done" });
  const m1 = await waitingJob("job-1", { topicId: t.id });
  await jobs.decide(KID, "job-1", true);
  assert.equal((await topics.readTopics(KID)).find((x) => x.id === t.id)!.status, "active");

  await storage.writeJson(path.join(storage.kidFolder(KID), "tutor", "current.json"), { subjectId: "fr", topicId: u.id, finished: [], current: null });
  await assert.rejects(topics.moveMaterial(KID, m1, u.id), /Fertig für heute/);
  await fs.rm(path.join(storage.kidFolder(KID), "tutor"), { recursive: true, force: true });
  await topics.moveMaterial(KID, m1, u.id);
});

test("the title fallback for older material is used only when the title is unique", async () => {
  await setUp();
  const m1 = await waitingJob("job-1", { suggestedTopic: "Unité 1", title: "Arbeitsblatt" });
  await waitingJob("job-2", { suggestedTopic: "Unité 1", title: "Arbeitsblatt" });
  await jobs.decide(KID, "job-1", true);
  await jobs.decide(KID, "job-2", true);
  const u2 = await topics.addTopic(KID, "fr", "Unité 2");
  await storage.writeKidFile(KID, "tasks.json", (await read("tasks.json")).map(({ materialId: _, ...t }) => t));
  await topics.moveMaterial(KID, m1, u2.id);
  assert.ok((await read("tasks.json")).every((t) => t.topicId !== u2.id)); // two jobs share the title: nothing moves by title
});

test("a topic practice works with a broken topics.json", async () => {
  await setUp();
  await storage.writeKidFile(KID, "topics.json", [null, { id: "tp-a", subject: "fr", name: "Unité 2", status: "active", created: "" }] as never);
  const { PracticeEpisode } = await import("../src/main/ibis/practice.ts");
  const ep = new PracticeEpisode(KID, "fr", { onView: () => {}, onFinished: () => {} }, { topicId: "tp-a" });
  const learner = (await ep.learner()) as { thisSession: { onlyTopic?: string } };
  assert.equal(learner.thisSession.onlyTopic, "Unité 2");
  ep.stop();
  await ep.flushed();
  await fs.rm(path.join(storage.kidFolder(KID), "tutor"), { recursive: true, force: true });
});

test("the subject of approved material is not changed while a practice on its topic is open", async () => {
  await setUp();
  const m1 = await waitingJob("job-1", { suggestedTopic: "Zahlen" });
  await jobs.decide(KID, "job-1", true);
  const [t] = await read("topics.json");
  await storage.writeJson(path.join(storage.kidFolder(KID), "tutor", "current.json"), { subjectId: "fr", topicId: t.id, finished: [], current: null });
  await assert.rejects(material.correctMaterial(KID, m1, { subject: "ma" }, true), /Fertig für heute/);
  assert.equal((await read("tasks.json"))[0].subject, "fr");
  await fs.rm(path.join(storage.kidFolder(KID), "tutor"), { recursive: true, force: true });
});

test("material migrated to a topic keeps it when its old job is saved again, and moving it updates the old job", async () => {
  await setUp();
  const t = await topics.addTopic(KID, "fr", "Bisheriger Stoff");
  const u = await topics.addTopic(KID, "fr", "Unité 2");
  // an approved job from before topics (no topicId), its entry tagged by the migration
  const m1 = await waitingJob("job-1");
  await storage.writeJson(inboxFile("job-1"), { ...(await jobs.inbox(KID)).find((j) => j.id === "job-1")!, status: "approved" });
  const list = await read("material.json");
  list[0].status = "approved"; list[0].topicId = t.id;
  await storage.writeKidFile(KID, "material.json", list);
  await material.correctMaterial(KID, m1, { topics: ["Familie", "Begleiter"] }, true); // saves the job again
  assert.equal((await read("material.json"))[0].topicId, t.id);

  // an old waiting job without materialId: moving its entry moves the job too
  const m2 = await waitingJob("job-2");
  const job2 = (await jobs.inbox(KID)).find((j) => j.id === "job-2")!;
  delete job2.materialId;
  await storage.writeJson(inboxFile("job-2"), job2);
  await topics.moveMaterial(KID, m2, u.id);
  assert.equal((await jobs.inbox(KID)).find((j) => j.id === "job-2")!.topicId, u.id);
});
