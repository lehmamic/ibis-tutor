// practiceHandlers.test.ts – The practice commands through the mediator, with in-memory repositories: the window only
// sends what the kid does, the main process chooses, checks and counts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { FinishPracticeCommand } from "../src/main/application/practice/commands/FinishPractice.ts";
import { NextTaskCommand } from "../src/main/application/practice/commands/NextTask.ts";
import { StartPracticeCommand } from "../src/main/application/practice/commands/StartPractice.ts";
import { SubmitAnswerCommand } from "../src/main/application/practice/commands/SubmitAnswer.ts";
import { Practice } from "../src/main/domain/practice/Practice.ts";
import type { PracticeTask } from "../src/main/domain/practice/types.ts";
import { eventText } from "../src/main/infrastructure/events/eventText.ts";
import { addDays } from "../src/shared/contracts/dates.ts";
import { TODAY } from "./fakes/goals.ts";
import { practiceMediator } from "./fakes/practice.ts";
import { topic } from "./fakes/topics.ts";

const KID = "kim";
const task = (id: string, topicId: string): PracticeTask & { topicId: string } =>
  ({ id, subject: "fr", topic: "Familie", level: 2, kind: "word", question: [id], solutions: ["sol-" + id], explain: "weil " + id, hint: "", topicId });

function setUp(stepKind = "practice") {
  const w = practiceMediator();
  w.topics.topics.push(topic("tp-a"), topic("tp-b"), topic("tp-m", "ma"));
  w.goals.seed(KID, {
    goals: [
      { id: "g-1", title: "Unité 2", subject: "fr", kind: "topic", topics: [], topicIds: ["tp-a"], status: "active", created: TODAY },
      { id: "g-2", title: "Brüche", subject: "ma", kind: "topic", topics: [], topicIds: ["tp-m"], status: "active", created: TODAY },
    ],
    plan: [{ id: "s-1", goalId: "g-1", subject: "fr", date: addDays(TODAY, 1), minutes: 15, kind: stepKind, title: "Üben", focus: [], status: "open" } as never],
  });
  w.record.content = {
    subjects: [{ id: "fr", name: "Französisch", level: 2 }, { id: "ma", name: "Mathe", level: 2 }],
    tasks: [task("a1", "tp-a"), task("a2", "tp-a"), task("b1", "tp-b"), task("b2", "tp-b")],
    words: [], cards: {},
  };
  const send = w.mediator.send.bind(w.mediator);
  const question = (v: { task?: { question: unknown[] } } | null | undefined) => String(v?.task?.question[0]);
  // Answers the task on the screen: right, or wrong as often as it takes to be over.
  const answer = async (right: boolean) => {
    let r = await send(SubmitAnswerCommand, { kidId: KID, text: right ? "sol-" + question(await view()) : "nein" });
    while (r.view?.task?.state === "retry") r = await send(SubmitAnswerCommand, { kidId: KID, text: "nein" });
    return r;
  };
  const view = async () => (await w.practices.load(KID, "alone")) && (await import("../src/main/application/practice/view.ts")).practiceView((await w.practices.load(KID, "alone"))!);
  return { ...w, send, question, answer };
}

test("a practice alone takes its tasks only from the scope", async () => {
  const w = setUp();
  const v = await w.send(StartPracticeCommand, { kidId: KID, subjectId: "fr", mode: "mixed", topicId: "tp-a" });
  assert.equal(v?.total, 2);
  const seen = [w.question(v)];
  await w.answer(true);
  seen.push(w.question(await w.send(NextTaskCommand, { kidId: KID })));
  assert.deepEqual(seen.sort(), ["a1", "a2"]);
  const whole = await w.send(StartPracticeCommand, { kidId: KID, subjectId: "fr", mode: "mixed", topicId: "tp-a", wholeSubject: true });
  assert.equal(whole?.total, 4);
});

test("a scope with nothing to practise starts nothing, a step of another subject fails", async () => {
  const w = setUp();
  assert.equal(await w.send(StartPracticeCommand, { kidId: KID, subjectId: "fr", mode: "flashcards" }), null);
  await assert.rejects(w.send(StartPracticeCommand, { kidId: KID, subjectId: "ma", mode: "mixed", stepId: "s-1" }), /Schritt gibt es nicht mehr/);
});

test("the screen never holds the solution of an open task", async () => {
  const w = setUp();
  const v = await w.send(StartPracticeCommand, { kidId: KID, subjectId: "fr", mode: "mixed", topicId: "tp-a" });
  assert.equal(v?.task?.solution, undefined);
  assert.equal(v?.task?.explain, undefined);
  assert.ok(!JSON.stringify(v).includes("sol-"));
  const retry = (await w.send(SubmitAnswerCommand, { kidId: KID, text: "nein" })).view!;
  assert.equal(retry.task?.state, "retry");
  assert.ok(!JSON.stringify(retry).includes("sol-"));
  const shown = (await w.send(SubmitAnswerCommand, { kidId: KID, text: "nein" })).view!;
  assert.equal(shown.task?.state, "shown");
  assert.equal(shown.task?.solution, "sol-" + w.question(v));
});

test("an answer after the task is over counts nothing", async () => {
  const w = setUp();
  await w.send(StartPracticeCommand, { kidId: KID, subjectId: "fr", mode: "mixed", topicId: "tp-a" });
  await w.answer(true);
  const late = await w.send(SubmitAnswerCommand, { kidId: KID, text: "nein" });
  assert.deepEqual([late.outcome.counted, late.view?.task?.attempts], [false, 1]);
});

test("no practice, no answer", async () => {
  const w = setUp();
  await assert.rejects(w.send(SubmitAnswerCommand, { kidId: KID, text: "x" }), /Keine Übung offen/);
  assert.equal(await w.send(FinishPracticeCommand, { kidId: KID }), null);
});

test("the end counts only what the practice counted: stars sent by the window have no effect", async () => {
  const w = setUp();
  await w.send(StartPracticeCommand, { kidId: KID, subjectId: "fr", mode: "mixed", topicId: "tp-a" });
  await w.answer(true);
  await w.send(NextTaskCommand, { kidId: KID });
  await w.answer(false);
  const end = await w.send(FinishPracticeCommand, { kidId: KID, stars: 500, correct: 2, total: 2 } as never);
  assert.deepEqual([end?.right, end?.total, end?.stars], [1, 2, 15]);
  assert.deepEqual([w.record.sessions[0].stars, w.record.sessions[0].correct, w.record.sessions[0].topicId], [15, 1, "tp-a"]);
  assert.deepEqual([w.progress.profile.stars, w.progress.profile.streak, w.progress.profile.lastDay], [15, 1, TODAY]);
  assert.ok(!w.practices.memory.size && !w.practices.files.size); // the practice is gone, also its file
  assert.deepEqual(w.raised().map(eventText), ['Kid practised alone: 1 of 2 right (mixed, Französisch, topics "tp-a").']);
});

test("a step is ticked off only after a full round, and only when it can be done alone", async () => {
  const half = setUp();
  await half.send(StartPracticeCommand, { kidId: KID, subjectId: "fr", mode: "mixed", stepId: "s-1" });
  await half.answer(true);
  const left = await half.send(FinishPracticeCommand, { kidId: KID }); // left halfway: what was answered counts
  assert.deepEqual([left?.right, left?.total], [1, 1]);
  assert.equal(half.goals.of(KID).plan[0].status, "open");
  assert.equal(half.record.sessions[0].stepId, undefined);

  const full = setUp();
  await full.send(StartPracticeCommand, { kidId: KID, subjectId: "fr", mode: "mixed", stepId: "s-1" });
  await full.answer(true);
  await full.send(NextTaskCommand, { kidId: KID });
  await full.answer(true);
  await full.send(FinishPracticeCommand, { kidId: KID });
  assert.deepEqual([full.goals.of(KID).plan[0].status, full.goals.of(KID).plan[0].result], ["done", { right: 2, total: 2 }]);
  assert.equal(full.record.sessions[0].stepId, "s-1");

  const ibisOnly = setUp("talk");
  await ibisOnly.send(StartPracticeCommand, { kidId: KID, subjectId: "fr", mode: "mixed", stepId: "s-1" });
  await ibisOnly.answer(true);
  await ibisOnly.send(NextTaskCommand, { kidId: KID });
  await ibisOnly.answer(true);
  await ibisOnly.send(FinishPracticeCommand, { kidId: KID });
  assert.equal(ibisOnly.goals.of(KID).plan[0].status, "open");
});

test("a goal that went to another subject meanwhile is left out of the session", async () => {
  const w = setUp();
  await w.send(StartPracticeCommand, { kidId: KID, subjectId: "fr", mode: "mixed", goalId: "g-1" });
  await w.answer(true);
  const files = w.goals.of(KID);
  w.goals.seed(KID, { ...files, goals: files.goals.map((g) => (g.id === "g-1" ? { ...g, subject: "ma" } : g)) });
  await w.send(FinishPracticeCommand, { kidId: KID });
  assert.equal(w.record.sessions[0].goalId, undefined);
});

test("mixed: the level of the subject follows, one step at a time", async () => {
  const w = setUp();
  await w.send(StartPracticeCommand, { kidId: KID, subjectId: "fr", mode: "mixed", wholeSubject: true });
  await w.answer(true);
  await w.send(NextTaskCommand, { kidId: KID });
  const up = await w.answer(true);
  assert.equal(up.outcome.levelChange, "up");
  await w.send(FinishPracticeCommand, { kidId: KID });
  assert.equal(w.record.content.subjects[0].level, 3);
});

test("flashcards: the boxes follow the answers, in order", async () => {
  const w = setUp();
  w.record.content.words = [{ id: "w1", subject: "fr", question: "die Mutter", answer: "la mère" }];
  w.record.content.cards = { w1: { box: 2, last: "2026-11-01" }, other: { box: 4, last: "2026-11-01" } };
  await w.send(StartPracticeCommand, { kidId: KID, subjectId: "fr", mode: "flashcards" });
  await w.send(SubmitAnswerCommand, { kidId: KID, text: "la mere" });
  await w.send(SubmitAnswerCommand, { kidId: KID, text: "la mère" }); // right, but on the second try
  const again = await w.send(NextTaskCommand, { kidId: KID }); // a word that was not right comes back once
  assert.equal(again.task?.state, "ask");
  await w.send(SubmitAnswerCommand, { kidId: KID, text: "la mère" });
  await w.send(FinishPracticeCommand, { kidId: KID });
  assert.deepEqual(w.record.content.cards, { w1: { box: 1, last: TODAY }, other: { box: 4, last: "2026-11-01" } });
});

test("a practice alone a crash left is saved at the next start, without ticking the step", async () => {
  const w = setUp();
  await w.send(StartPracticeCommand, { kidId: KID, subjectId: "fr", mode: "mixed", stepId: "s-1" });
  await w.answer(true);
  await w.send(NextTaskCommand, { kidId: KID });
  await w.answer(true);
  w.practices.crash();
  w.actor.actor = "app";
  const saved = await w.send(FinishPracticeCommand, { kidId: KID, recovered: true });
  assert.deepEqual([saved?.right, saved?.total], [2, 2]);
  assert.equal(w.goals.of(KID).plan[0].status, "open");
  assert.equal(w.practices.files.size, 0);
});

test("a new practice alone saves the one before first", async () => {
  const w = setUp();
  await w.send(StartPracticeCommand, { kidId: KID, subjectId: "fr", mode: "mixed", topicId: "tp-a" });
  await w.answer(true);
  await w.send(StartPracticeCommand, { kidId: KID, subjectId: "fr", mode: "mixed", topicId: "tp-b" });
  assert.equal(w.record.sessions.length, 1);
});

test("a start that fails its checks leaves the practice before open and unsaved", async () => {
  const w = setUp();
  await w.send(StartPracticeCommand, { kidId: KID, subjectId: "fr", mode: "mixed", topicId: "tp-a" });
  await w.answer(true);
  await assert.rejects(w.send(StartPracticeCommand, { kidId: KID, subjectId: "fr", mode: "mixed", stepId: "s-gone" }), /Schritt gibt es nicht mehr/);
  assert.equal(w.record.sessions.length, 0);
  assert.ok(w.practices.files.has(`${KID}/alone`));
  w.practices.crash();
  assert.equal((await w.practices.load(KID, "alone"))?.isDone, false);
});

test("with Ibis: an answer goes only to the practice it was given in", async () => {
  const w = setUp();
  const p = Practice.withIbis(KID, { mode: "learn", subjectId: "fr", topicIds: [], startedAt: "2026-12-07T09:00:00.000Z" });
  p.put(task("a1", "tp-a"));
  w.practices.start(p);
  await assert.rejects(w.send(SubmitAnswerCommand, { kidId: KID, kind: "ibis", text: "sol-a1", startedAt: "2026-12-07T08:00:00.000Z" }), /Keine Übung offen/);
  const r = await w.send(SubmitAnswerCommand, { kidId: KID, kind: "ibis", text: "sol-a1", startedAt: "2026-12-07T09:00:00.000Z" });
  assert.deepEqual([r.outcome.ok, r.view], [true, undefined]);
  w.actor.actor = "app";
  const end = await w.send(FinishPracticeCommand, { kidId: KID, kind: "ibis", summary: "Gut gemacht.", level: 5, startedAt: "2026-12-07T09:00:00.000Z" });
  assert.deepEqual([end?.right, end?.total, w.record.sessions[0].mode, w.record.sessions[0].summary], [1, 1, "tutor", "Gut gemacht."]);
  assert.equal(w.record.content.subjects[0].level, 3); // Ibis wanted 5: one step at a time
});
