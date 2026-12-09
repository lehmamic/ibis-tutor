// topicHandlers.test.ts – The topic use cases through the mediator, against in-memory repositories and content.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Actor } from "../src/main/application/abstractions/ICurrentActor.ts";
import { createMediator, register } from "../src/main/application/behaviors/createMediator.ts";
import { standardBehaviors } from "../src/main/application/behaviors/index.ts";
import { AddTopicCommand, AddTopicCommandHandler } from "../src/main/application/topics/commands/AddTopic.ts";
import { MergeTopicsCommand, MergeTopicsCommandHandler } from "../src/main/application/topics/commands/MergeTopics.ts";
import { MoveMaterialCommand, MoveMaterialCommandHandler } from "../src/main/application/topics/commands/MoveMaterial.ts";
import { RenameTopicCommand, RenameTopicCommandHandler } from "../src/main/application/topics/commands/RenameTopic.ts";
import { SetTopicStatusCommand, SetTopicStatusCommandHandler } from "../src/main/application/topics/commands/SetTopicStatus.ts";
import { GetPracticeScopeQuery, GetPracticeScopeQueryHandler } from "../src/main/application/topics/queries/GetPracticeScope.ts";
import { GetTopicStatsQuery, GetTopicStatsQueryHandler, RECENT_DAYS } from "../src/main/application/topics/queries/GetTopicStats.ts";
import { KidError } from "../src/main/domain/KidError.ts";
import type { TopicEvent } from "../src/main/domain/topics/events.ts";
import { addDays } from "../src/shared/contracts/dates.ts";
import type { Session } from "../src/shared/views/kids.ts";
import { FakeLocks, RecordingEventLog, TODAY } from "./fakes/goals.ts";
import { addMaterial, topic, topicDeps } from "./fakes/topics.ts";

const KID = "kim";

function setUp() {
  const world = topicDeps();
  const events = new RecordingEventLog();
  const locks = new FakeLocks();
  const deps = world.topicDeps;
  const mediator = createMediator(
    [
      register(AddTopicCommand, new AddTopicCommandHandler(deps)),
      register(RenameTopicCommand, new RenameTopicCommandHandler(deps)),
      register(SetTopicStatusCommand, new SetTopicStatusCommandHandler(deps)),
      register(MergeTopicsCommand, new MergeTopicsCommandHandler(deps)),
      register(MoveMaterialCommand, new MoveMaterialCommandHandler(deps)),
      register(GetPracticeScopeQuery, new GetPracticeScopeQueryHandler(deps)),
      register(GetTopicStatsQuery, new GetTopicStatsQueryHandler(deps)),
    ],
    standardBehaviors({
      logger: { debug: () => {}, error: () => {} },
      actor: world.actor,
      folder: { missing: false, moving: false },
      locks,
      participants: [world.topics, world.goals],
      events,
      eventHandlers: world.eventHandlers,
    }),
  );
  const as = (actor: Actor) => {
    world.actor.actor = actor;
    return mediator;
  };
  const told = () => events.written.flatMap((w) => w.events as TopicEvent[]);
  return { ...world, as, told, locks };
}

test("AddTopic: the kid's topic is saved and told; a broken name or a gone subject is refused in German", async () => {
  const w = setUp();
  await assert.rejects(w.as("kid").send(AddTopicCommand, { kidId: KID, subjectId: "fr", name: "  " }), (e) => e instanceof KidError && /Namen/.test(e.message));
  await assert.rejects(w.as("kid").send(AddTopicCommand, { kidId: KID, subjectId: "de", name: "X" }), /Fach gibt es nicht mehr/);
  const t = await w.as("kid").send(AddTopicCommand, { kidId: KID, subjectId: "fr", name: "Unité 3" });
  assert.deepEqual(w.topics.topics.map((x) => x.name), ["Unité 3"]);
  assert.deepEqual(w.told(), [{ type: "TopicAdded", topicId: t.id, name: "Unité 3", subject: "fr" }]);
  assert.deepEqual(w.locks.taken, ["kim/content", "kim/plan", "kim/content", "kim/plan", "kim/content", "kim/plan"], "a topic change takes the content lock first");
});

test("RenameTopic and SetTopicStatus: one event each, a broken id is a topic that is not there", async () => {
  const w = setUp();
  w.topics.topics.push(topic("tp-a", "ma", { name: "Brüche", fromMaterial: true }));
  await assert.rejects(w.as("kid").send(RenameTopicCommand, { kidId: KID, topicId: "../x", name: "x" }), /Dieses Thema gibt es nicht\./);
  const renamed = await w.as("kid").send(RenameTopicCommand, { kidId: KID, topicId: "tp-a", name: "Dezimalzahlen" });
  assert.equal(renamed.name, "Dezimalzahlen");
  assert.equal(w.topics.topics[0].fromMaterial, undefined);
  await assert.rejects(w.as("kid").send(SetTopicStatusCommand, { kidId: KID, topicId: "tp-a", status: "old" }), /«aktuell» oder «abgeschlossen»/);
  await w.as("kid").send(SetTopicStatusCommand, { kidId: KID, topicId: "tp-a", status: "done" });
  assert.equal(w.topics.topics[0].status, "done");
  assert.deepEqual(w.told().map((e) => e.type), ["TopicRenamed", "TopicStatusChanged"]);
});

test("MergeTopics: content, goals and steps follow in the same command; Ibis' merge is no news for Ibis", async () => {
  const w = setUp();
  w.topics.topics.push(topic("tp-a"), topic("tp-b"));
  addMaterial(w.content, "m-1", "fr", "tp-a");
  w.goals.seed(KID, {
    goals: [{ id: "g-1", title: "G", subject: "fr", kind: "topic", topics: [], topicIds: ["tp-a", "tp-b"], status: "active", created: TODAY }],
    plan: [{ id: "s-1", goalId: "g-1", subject: "fr", date: TODAY, minutes: 15, kind: "practice", title: "S", focus: [], topicId: "tp-a", status: "open" }],
  });
  const done = await w.as("kid").send(MergeTopicsCommand, { kidId: KID, topicId: "tp-a", intoId: "tp-b" });
  assert.equal(done.into.id, "tp-b");
  assert.equal(w.topics.topics.find((t) => t.id === "tp-a")!.mergedInto, "tp-b");
  assert.equal(w.content.tasks[0].topicId, "tp-b");
  assert.equal(w.content.jobs[0].topicId, "tp-b");
  assert.deepEqual(w.goals.of(KID).goals[0].topicIds, ["tp-b"]);
  assert.equal(w.goals.of(KID).plan[0].topicId, "tp-b");
  assert.deepEqual(w.told().map((e) => e.type), ["TopicMerged"]);
  w.topics.topics.push(topic("tp-c"));
  await w.as("ibis").send(MergeTopicsCommand, { kidId: KID, topicId: "tp-c", intoId: "tp-b" });
  assert.equal(w.told().length, 1);
  await assert.rejects(w.as("kid").send(MergeTopicsCommand, { kidId: KID, topicId: "tp-b", intoId: "tp-c" }), /sich selbst/);
});

test("MoveMaterial: the empty topic Ibis made goes away, or into the target when a goal is about it", async () => {
  const w = setUp();
  w.topics.topics.push(topic("tp-ibis", "fr", { fromMaterial: true }), topic("tp-kid", "fr", { status: "done" }), topic("tp-ma", "ma"));
  addMaterial(w.content, "m-1", "fr", "tp-ibis");
  await assert.rejects(w.as("kid").send(MoveMaterialCommand, { kidId: KID, materialId: "m-1", topicId: "tp-ma" }), /anderen Fach/);
  await assert.rejects(w.as("kid").send(MoveMaterialCommand, { kidId: KID, materialId: "m-x", topicId: "tp-kid" }), /Material gibt es nicht mehr/);
  await w.as("kid").send(MoveMaterialCommand, { kidId: KID, materialId: "m-1", topicId: "tp-kid" });
  assert.deepEqual(w.topics.topics.map((t) => t.id), ["tp-kid", "tp-ma"], "the empty topic of Ibis is removed");
  assert.equal(w.topics.topics[0].status, "active", "approved material moved in: current again");
  assert.equal(w.content.tasks[0].topicId, "tp-kid");
  assert.deepEqual(w.told().map((e) => e.type), ["MaterialMoved", "TopicRemoved"]);

  const chosen = setUp();
  chosen.topics.topics.push(topic("tp-ibis", "fr", { fromMaterial: true }), topic("tp-kid"));
  addMaterial(chosen.content, "m-1", "fr", "tp-ibis");
  chosen.goals.seed(KID, { goals: [{ id: "g-1", title: "G", subject: "fr", kind: "topic", topics: [], topicIds: ["tp-ibis"], status: "active", created: TODAY }] });
  await chosen.as("kid").send(MoveMaterialCommand, { kidId: KID, materialId: "m-1", topicId: "tp-kid" });
  assert.equal(chosen.topics.topics[0].mergedInto, "tp-kid");
  assert.deepEqual(chosen.goals.of(KID).goals[0].topicIds, ["tp-kid"], "the goal follows TopicMerged");
  assert.deepEqual(chosen.told().map((e) => e.type), ["MaterialMoved", "TopicMerged"]);

  const running = setUp();
  running.topics.topics.push(topic("tp-a"), topic("tp-b"));
  addMaterial(running.content, "m-1", "fr", "tp-a", "running");
  await assert.rejects(running.as("kid").send(MoveMaterialCommand, { kidId: KID, materialId: "m-1", topicId: "tp-b" }), /liest dieses Material noch/);
});

test("GetPracticeScope: a step's topic, else its goal's topics; one topic; English errors for Ibis", async () => {
  const w = setUp();
  w.topics.topics.push(topic("tp-z", "ma"), topic("tp-y", "ma"), topic("tp-old", "ma", { mergedInto: "tp-z" }), topic("tp-f"));
  w.goals.seed(KID, {
    goals: [{ id: "g-z", title: "Z", subject: "ma", kind: "topic", topics: [], topicIds: ["tp-old", "tp-y"], status: "active", created: TODAY }],
    plan: [
      { id: "s-one", goalId: "g-z", subject: "ma", date: TODAY, minutes: 15, kind: "practice", title: "S", focus: [], topicId: "tp-y", status: "open" },
      { id: "s-mixed", goalId: "g-z", subject: "ma", date: TODAY, minutes: 15, kind: "practice", title: "S", focus: [], status: "open" },
    ],
  });
  const ask = (input: Record<string, unknown>) => w.as("ibis").send(GetPracticeScopeQuery, { kidId: KID, subjectId: "ma", ...input });
  assert.deepEqual(await ask({ stepId: "s-one" }), ["tp-y"]);
  assert.deepEqual(await ask({ stepId: "s-mixed" }), ["tp-z", "tp-y"]);
  assert.deepEqual(await ask({ goalId: "g-z" }), ["tp-z", "tp-y"]);
  assert.deepEqual(await ask({ topicId: "tp-old" }), ["tp-z"]);
  assert.equal(await ask({}), undefined);
  await assert.rejects(ask({ stepId: "s-x" }), /^Error: Unknown step s-x for subject ma\.$/);
  await assert.rejects(ask({ topicId: "tp-f" }), /Unknown topic tp-f for subject ma\. Use a topic id of this subject from get_overview, or leave topicId out\./);
});

test("GetTopicStats: tasks, words, material, goals, rates, blocks, last activity and whether a topic is current", async () => {
  const w = setUp();
  const long = addDays(TODAY, -RECENT_DAYS - 5);
  w.topics.topics.push(topic("tp-a", "fr", { created: long }), topic("tp-old", "fr", { mergedInto: "tp-a" }), topic("tp-rest", "fr", { created: long }), topic("tp-exam", "fr", { created: long }));
  addMaterial(w.content, "m-1", "fr", "tp-old");
  w.content.entries[0].created = `${long}T08:00:00.000Z`;
  w.content.tasks.push({ ...w.content.tasks[0], id: "t-2", topic: "Other" });
  w.content.words.push({ id: "w-1", subject: "fr", question: "q", answer: "a", topicId: "tp-a" });
  w.content.subjects.push({ id: "fr", name: "Französisch", color: "", book: "", level: 1, stumblingBlocks: ["Akzent"], material: 1 });
  w.content.jobs[0].result = { summary: "", kind: "textbook", words: [], tasks: [], stumblingBlocks: ["Akzent", "Old"], goals: [] };
  const session: Session = { date: `${TODAY}T09:00:00.000Z`, subject: "fr", mode: "mixed", correct: 1, total: 3, minutes: 5, tasks: [
    { topic: "Tag", level: 1, correct: true, attempts: 1, taskId: "t-m-1" },
    { topic: "Tag", level: 1, correct: false, attempts: 2, taskId: "t-m-1", tag: "Akzent" },
    { topic: "w", level: 1, correct: false, attempts: 1, wordId: "w-1" },
  ] } as unknown as Session;
  w.content.sessions.push(session);
  w.goals.seed(KID, { goals: [{ id: "g-e", title: "E", subject: "fr", kind: "exam", topics: [], topicIds: ["tp-exam"], targetDate: addDays(TODAY, 5), status: "active", created: TODAY }] });
  const stats = await w.as("kid").send(GetTopicStatsQuery, { kidId: KID });
  assert.deepEqual(Object.keys(stats), ["tp-a", "tp-rest", "tp-exam"], "only live topics");
  const a = stats["tp-a"];
  assert.deepEqual([a.taskIds, a.wordIds, a.materialIds], [["t-m-1", "t-2"], ["w-1"], ["m-1"]]);
  assert.equal(a.lastActive, TODAY);
  assert.equal(a.current, true);
  assert.equal(a.rate, 1 / 3);
  assert.deepEqual(a.tagRates, { Tag: 0.5, Other: null });
  assert.deepEqual(a.blocks.fromSheets, ["Akzent"], "only blocks still current in the subject");
  assert.equal(stats["tp-rest"].current, false, "nobody touched it for weeks");
  assert.equal(stats["tp-rest"].rate, null);
  assert.equal(stats["tp-exam"].current, true, "an exam ahead keeps it current");
  assert.deepEqual(stats["tp-exam"].goalIds, ["g-e"]);
});
