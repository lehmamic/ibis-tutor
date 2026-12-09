// topicDomain.test.ts – The rules of topics (TopicBook), without files: names, status, merge, leaving material,
// and the events each change raises.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { KidError } from "../src/main/domain/KidError.ts";
import { GoalBook } from "../src/main/domain/goals/GoalBook.ts";
import type { GoalProps, PlanStepProps } from "../src/main/domain/goals/types.ts";
import { DEFAULT_TOPIC, canonical, cleanName, sameName } from "../src/main/domain/topics/Topic.ts";
import { TopicBook } from "../src/main/domain/topics/TopicBook.ts";
import type { TopicEvent } from "../src/main/domain/topics/events.ts";
import { canonicalTopic, cleanTopicName, sameName as sharedSameName } from "../src/shared/views/topics.ts";
import { eventText } from "../src/main/infrastructure/events/eventText.ts";
import { topic } from "./fakes/topics.ts";

const KID = "kim";
let n = 0;
const fresh = () => ({ id: `tp-${++n}`, created: "2026-12-07T10:00:00.000Z" });
const book = (...topics: ReturnType<typeof topic>[]) => TopicBook.restore(KID, topics);
const told = (b: TopicBook) => b.takeEvents() as TopicEvent[];
const kidError = (pattern: RegExp) => (e: unknown) => e instanceof KidError && pattern.test(e.message);

test("the domain helpers and the window's helpers in shared/topics.ts agree", () => {
  const names = ["Unité", "unite", "UNITÉ 2", "Brüche", "Bruche", "  Dezimal   zahlen ", "x".repeat(50), ""];
  for (const a of names) {
    assert.equal(cleanName(a), cleanTopicName(a), a);
    for (const b of names) assert.equal(sameName(a, b), sharedSameName(a, b), `${a} / ${b}`);
  }
  const topics = [topic("a", "fr", { mergedInto: "b" }), topic("b", "fr", { mergedInto: "c" }), topic("c"), topic("loop1", "fr", { mergedInto: "loop2" }), topic("loop2", "fr", { mergedInto: "loop1" })];
  for (const id of ["a", "b", "c", "loop1", "missing", undefined]) assert.equal(canonical(topics, id)?.id, canonicalTopic(topics, id)?.id, String(id));
});

test("the kid adds a topic: a clean name, new among the live topics of the subject", () => {
  const b = book(topic("tp-old", "ma", { name: "Brüche", mergedInto: "tp-x" }), topic("tp-x", "ma", { name: "Zahlen" }));
  const t = b.add("ma", "  Dezimal  zahlen ", fresh());
  assert.equal(t.name, "Dezimal zahlen");
  assert.deepEqual(told(b), [{ type: "TopicAdded", topicId: t.id, name: "Dezimal zahlen", subject: "ma" }]);
  assert.throws(() => b.add("ma", "dezimal zahlen", fresh()), kidError(/«dezimal zahlen» gibt es schon/));
  assert.throws(() => b.add("ma", "   ", fresh()), kidError(/Gib dem Thema einen Namen/));
  b.add("fr", "Dezimal zahlen", fresh()); // another subject may have the same name
  b.add("ma", "Brüche", fresh()); // the name of a merged topic is free again
  assert.equal(b.live().length, 4);
});

test("a topic named in the goal form or for material: found by its name, else made without an event", () => {
  const b = book(topic("tp-u", "fr", { name: "Unité 1", status: "done" }));
  assert.equal(b.findOrAdd("fr", "unite 1", "goal", fresh()).id, "tp-u");
  assert.equal(b.canonical("tp-u")!.status, "done", "the goal form does not reopen it");
  assert.equal(b.findOrAdd("fr", "Unité 1", "material", fresh()).status, "active", "new material reopens it");
  const made = b.findOrAdd("fr", "", "material", fresh());
  assert.equal(made.name, DEFAULT_TOPIC);
  assert.equal(made.fromMaterial, true);
  assert.equal(b.findOrAdd("fr", "Neu", "goal", fresh()).fromMaterial, false);
  assert.throws(() => b.findOrAdd("fr", " ", "goal", fresh()), kidError(/Namen/));
  assert.deepEqual(told(b), []);
});

test("rename and status: the kid decides about the topic, so it is the kid's now", () => {
  const b = book(topic("tp-a", "ma", { name: "Brüche", fromMaterial: true }), topic("tp-b", "ma", { name: "Zahlen" }), topic("tp-m", "ma", { mergedInto: "tp-a" }));
  assert.throws(() => b.rename("tp-a", "zahlen"), kidError(/gibt es schon/));
  assert.throws(() => b.rename("tp-gone", "X"), kidError(/gibt es nicht mehr/));
  const renamed = b.rename("tp-m", "Brüche und Zahlen"); // a merged id leads to the live topic
  assert.equal(renamed.id, "tp-a");
  assert.equal(renamed.fromMaterial, false);
  b.rename("tp-a", "brüche und zahlen"); // the same topic may change its spelling
  b.setStatus("tp-b", "done");
  assert.deepEqual(told(b), [
    { type: "TopicRenamed", topicId: "tp-a", before: "Brüche", name: "Brüche und Zahlen", status: "active" },
    { type: "TopicRenamed", topicId: "tp-a", before: "Brüche und Zahlen", name: "brüche und zahlen", status: "active" },
    { type: "TopicStatusChanged", topicId: "tp-b", name: "Zahlen", status: "done" },
  ]);
  assert.throws(() => b.setStatus("tp-b", "old" as never), kidError(/«aktuell» oder «abgeschlossen»/));
});

test("merge: same subject, not into itself; the old topic points on, and what was current stays current", () => {
  const b = book(topic("tp-a", "fr", { name: "Unité 1" }), topic("tp-b", "fr", { name: "Unité 2", status: "done", fromMaterial: true }), topic("tp-m", "ma"), topic("tp-c", "fr", { mergedInto: "tp-b" }));
  assert.throws(() => b.merge("tp-a", "tp-m"), kidError(/gleichen Fach/));
  assert.throws(() => b.merge("tp-c", "tp-b"), kidError(/sich selbst/), "a merged id leads to the topic it went into");
  assert.throws(() => b.merge("tp-a", "tp-x"), kidError(/gibt es nicht mehr/));
  const { from, into } = b.merge("tp-a", "tp-c");
  assert.equal(from.id, "tp-a");
  assert.equal(into.id, "tp-b");
  assert.equal(b.canonical("tp-a")!.id, "tp-b");
  assert.equal(into.status, "active");
  assert.equal(into.fromMaterial, false);
  assert.deepEqual(told(b), [{ type: "TopicMerged", fromId: "tp-a", fromName: "Unité 1", intoId: "tp-b", intoName: "Unité 2", reason: "kid" }]);
  const done = book(topic("tp-a", "fr", { status: "done" }), topic("tp-b", "fr", { status: "done" }));
  done.merge("tp-a", "tp-b");
  assert.equal(done.canonical("tp-b")!.status, "done", "two closed topics stay closed");
});

test("leaving: only a topic Ibis made goes away, and never one a topic of the kid went into", () => {
  const b = book(topic("tp-ibis", "fr", { fromMaterial: true }), topic("tp-kid", "fr"), topic("tp-into", "fr", { fromMaterial: true }), topic("tp-k2", "fr", { mergedInto: "tp-into" }));
  assert.equal(b.leaving("tp-ibis")?.id, "tp-ibis");
  assert.equal(b.leaving("tp-kid"), undefined);
  assert.equal(b.leaving("tp-into"), undefined);
  assert.equal(b.leaving(undefined), undefined);
});

test("leave: chosen with a target in the subject merges; chosen without one stays; else removed with Ibis' merged topics", () => {
  const setUp = () => book(topic("tp-old", "fr", { fromMaterial: true }), topic("tp-new", "fr"), topic("tp-ma", "ma"), topic("tp-sub", "fr", { fromMaterial: true, mergedInto: "tp-old" }));
  const merged = setUp();
  assert.equal(merged.leave(merged.leaving("tp-old")!, true, "tp-new"), "merged");
  assert.equal(merged.canonical("tp-sub")!.id, "tp-new");
  assert.deepEqual(told(merged), [{ type: "TopicMerged", fromId: "tp-old", fromName: "tp-old", intoId: "tp-new", intoName: "tp-new", reason: "materialLeft" }]);
  for (const target of [undefined, "tp-ma", "tp-old"]) {
    const stays = setUp();
    assert.equal(stays.leave(stays.leaving("tp-old")!, true, target), "stays", String(target));
    assert.deepEqual(told(stays), []);
  }
  const removed = setUp();
  assert.equal(removed.leave(removed.leaving("tp-old")!, false, "tp-new"), "removed");
  assert.deepEqual(removed.list().map((t) => t.id), ["tp-new", "tp-ma"]);
  assert.deepEqual(told(removed), [{ type: "TopicRemoved", topicId: "tp-old", name: "tp-old", removed: ["tp-sub"] }]);
});

test("goals follow a merge, and a goal or open step is the kid's choice of a topic", () => {
  const goal = (id: string, topicIds: string[], status: GoalProps["status"] = "active"): GoalProps => ({ id, title: id, subject: "fr", kind: "topic", topics: [], topicIds, status, created: "" });
  const step = (id: string, topicId: string, status: PlanStepProps["status"] = "open"): PlanStepProps => ({ id, subject: "fr", date: "2026-12-08", minutes: 15, kind: "practice", title: id, focus: [], topicId, status });
  const goals = GoalBook.restore(KID, { goals: [goal("g-1", ["tp-a", "tp-b"]), goal("g-2", ["tp-x"], "dropped")], plan: [step("s-1", "tp-a"), step("s-2", "tp-y", "done")], appointments: [] });
  assert.equal(goals.choosesTopic((id) => id === "tp-a"), true);
  assert.equal(goals.choosesTopic((id) => id === "tp-x"), false, "a dropped goal does not count");
  assert.equal(goals.choosesTopic((id) => id === "tp-y"), false, "a done step does not count");
  goals.followTopicMerge("tp-a", "tp-b");
  const files = goals.toFiles();
  assert.deepEqual(files.goals[0].topicIds, ["tp-b"]);
  assert.equal(files.plan[0].topicId, "tp-b");
  assert.deepEqual(goals.takeEvents(), []);
});

test("every topic event has its sentence for Ibis", () => {
  const sentences = [
    eventText({ type: "TopicAdded", topicId: "tp-1", name: "Brüche", subject: "ma" } as TopicEvent),
    eventText({ type: "TopicRenamed", topicId: "tp-1", before: "B", name: "Brüche", status: "active" } as TopicEvent),
    eventText({ type: "TopicStatusChanged", topicId: "tp-1", name: "Brüche", status: "done" } as TopicEvent),
    eventText({ type: "TopicMerged", fromId: "tp-1", fromName: "A", intoId: "tp-2", intoName: "B", reason: "kid" } as TopicEvent),
    eventText({ type: "MaterialMoved", materialId: "m-1", topicId: "tp-2" } as TopicEvent),
  ];
  assert.deepEqual(sentences, [
    "Kid added topic «Brüche» (tp-1) to subject ma.",
    "Kid changed topic tp-1: now «Brüche», active.",
    "Kid changed topic tp-1: now «Brüche», done (only for repeating).",
    "Kid merged topic «A» (tp-1) into «B» (tp-2); its material, words and tasks moved along.",
    "Kid moved material m-1 to topic tp-2.",
  ]);
  assert.match(eventText({ type: "TopicMerged", fromId: "tp-1", fromName: "A", intoId: "tp-2", intoName: "B", reason: "materialLeft" } as TopicEvent)!, /lost its material/);
  assert.match(eventText({ type: "TopicRemoved", topicId: "tp-1", name: "A", removed: ["tp-0"] } as TopicEvent)!, /removed.*tp-0/);
});

test("the old topic code keeps no rule of its own and knows neither goals.ts nor the composition root", () => {
  const source = fs.readFileSync(path.join(import.meta.dirname, "..", "src", "main", "infrastructure", "content", "topics.ts"), "utf8");
  assert.doesNotMatch(source, /from "\.\/goals\.ts"|compositionRoot/);
  assert.doesNotMatch(source, /new KidError|throw /);
});

test("the events of the entry points that are not moved yet keep the sentences Ibis knows", () => {
  const text = (e: object) => eventText(e as never);
  assert.equal(text({ type: "ProfileChanged", nickname: "Kim", maxMinutes: 40 }), 'The profile was changed: name "Kim", at most 40 minutes per day.');
  assert.equal(text({ type: "PracticeFinished", right: 3, total: 5, mode: "mixed", subjectName: "Mathe", covers: 'topics "Brüche"' }), 'Kid practised alone: 3 of 5 right (mixed, Mathe, topics "Brüche").');
  assert.equal(text({ type: "SubjectAdded", subjectId: "nmg", name: "NMG" }), "Kid added subject «NMG» (nmg).");
  assert.equal(text({ type: "MaterialCorrected", materialId: "m-1", jobId: "j-1", subject: null }), "Kid corrected material m-1 (job j-1): subject none, topic made on approval.");
  assert.equal(text({ type: "ExercisesRequested", topicId: "tp-1", jobId: "j-2" }), "Kid asked for new exercises for topic tp-1 (job j-2).");
  assert.equal(text({ type: "WorksheetMade", sheetId: "ws-1", code: "ABC", title: "Brüche", stepId: "s-1" }), "Kid made worksheet ABC (ws-1) «Brüche» by hand for step s-1.");
  assert.equal(text({ type: "PlanWritten", goalId: "g-1", title: "Unité 2", steps: 4 }), 'The plan of goal "Unité 2" (g-1) was written: 4 steps.');
});

test("index.ts writes no event sentence of its own any more", () => {
  const source = fs.readFileSync(path.join(import.meta.dirname, "..", "src", "main", "index.ts"), "utf8");
  assert.doesNotMatch(source, /pushEvent/);
});
