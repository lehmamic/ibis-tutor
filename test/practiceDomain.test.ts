// practiceDomain.test.ts – The rules of a running practice (domain/practice), the same for practising alone and with
// Ibis: the answer check, tries, stars, «right», the mistake tag, the level in mixed, the flashcard that comes back,
// the session it becomes and the file it is kept in. No files, no UI.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkAnswer, WRITE_SOMETHING } from "../src/main/domain/practice/checkAnswer.ts";
import { Practice, starsFor } from "../src/main/domain/practice/Practice.ts";
import type { PracticeInfo, PracticeTask } from "../src/main/domain/practice/types.ts";

const task = (id: string, over: Partial<PracticeTask> = {}): PracticeTask =>
  ({ id, subject: "fr", topic: "Familie", level: 2, kind: "word", question: ["die Mutter"], solutions: ["la mère"], explain: "", hint: "", ...over });
const word = (id: string) => task("word-" + id, { wordId: id, topic: "Lernkartei", level: 0 });
const info = (mode: PracticeInfo["mode"] = "mixed"): Omit<PracticeInfo, "kind"> => ({ mode, subjectId: "fr", topicIds: [], startedAt: "2026-12-07T10:00:00.000Z" });
const alone = (tasks: PracticeTask[], mode: PracticeInfo["mode"] = "mixed", level = 2) => Practice.alone("kim", info(mode), tasks, level);

test("the check: a choice is its first solution, a number allows comma and point, a word says what is wrong", () => {
  assert.equal(checkAnswer({ kind: "choice", solutions: ["b", "a"] }, "b").ok, true);
  assert.equal(checkAnswer({ kind: "choice", solutions: ["b", "a"] }, "a").ok, false);
  assert.equal(checkAnswer({ kind: "number", solutions: ["1.4"] }, "1,40").ok, true);
  assert.equal(checkAnswer({ kind: "number", solutions: ["1.4"] }, " 1.4 ").ok, true);
  assert.equal(checkAnswer({ kind: "number", solutions: ["1.4"] }, "1.5").ok, false);
  const accent = checkAnswer({ kind: "word", solutions: ["la mère"] }, "la mere");
  assert.deepEqual([accent.ok, accent.tag], [false, "Akzent"]);
  assert.equal(checkAnswer({ kind: "word", solutions: ["la mère"] }, "le mère").tag, "Begleiter verwechselt");
});

test("tries per way: alone 2, with Ibis 3, in a practice test 1", () => {
  assert.equal(alone([task("a")]).tries, 2);
  assert.equal(Practice.withIbis("kim", info("learn")).tries, 3);
  assert.equal(Practice.withIbis("kim", info("test")).tries, 1);
});

test("stars: 15 on the first try, 8 on the second, none after", () => {
  assert.deepEqual([1, 2, 3].map(starsFor), [15, 8, 0]);
  const p = alone([task("a"), task("b"), task("c")]);
  p.answer("la mère");
  p.next();
  p.answer("x"); p.answer("la mère");
  p.next();
  p.answer("x"); p.answer("y");
  assert.equal(p.stars, 23);
  assert.deepEqual(p.over.map((r) => r.attempts.length), [1, 2, 2]);
});

test("an empty answer uses no try and says so", () => {
  const p = alone([task("a")]);
  const out = p.answer("   ");
  assert.deepEqual([out.counted, out.hint, p.current!.attempts.length], [false, WRITE_SOMETHING, 0]);
  const choice = alone([task("c", { kind: "choice", choices: ["x", "y"], solutions: ["x"] })]);
  assert.equal(choice.answer("").counted, true); // a choice has no empty answer
});

test("an answer to a task that is over counts nothing", () => {
  const p = alone([task("a"), task("b")]);
  p.answer("la mère");
  const late = p.answer("x");
  assert.deepEqual([late.counted, late.over, p.current!.attempts.length], [false, true, 1]);
});

test("«right» means right on the first try; the mistake tag is the first tagged wrong try, else the topic", () => {
  const p = alone([task("a"), task("b"), task("c")]);
  p.answer("la mere"); p.answer("la mère"); // Akzent, then right on the second try
  p.next();
  p.answer("xyz"); p.answer("qqq");         // "Wort" has a tag too
  p.next();
  p.answer("la mère");
  const s = p.toSession("2026-12-07T10:30:00.000Z")!;
  assert.deepEqual(s.tasks.map((t) => [t.correct, t.tag]), [[false, "Akzent"], [false, "Wort"], [true, undefined]]);
  assert.deepEqual([s.correct, s.total, s.mode], [1, 3, "mixed"]);
});

test("mixed: the level goes up after 2 right and down after 2 wrong", () => {
  const p = alone([task("a"), task("b"), task("c"), task("d")], "mixed", 3);
  assert.equal(p.answer("la mère").levelChange, undefined);
  p.next();
  assert.equal(p.answer("la mère").levelChange, "up");
  assert.equal(p.levelChange, 4);
  p.next();
  p.answer("x"); p.answer("x");
  p.next();
  p.answer("x");
  assert.equal(p.answer("x").levelChange, "down");
  assert.equal(p.levelChange, undefined); // back where it started
});

test("flashcards: a word that was not right comes back once at the end", () => {
  const p = alone([word("w1"), word("w2")], "flashcards");
  p.answer("x"); p.answer("y");
  assert.equal(p.left, 2);
  assert.ok(p.next());
  p.answer("la mère");
  assert.ok(p.next());
  assert.equal(p.current!.task.wordId, "w1");
  p.answer("x"); p.answer("y");
  assert.equal(p.left, 0); // not a third time
  assert.ok(!p.next());
  assert.equal(p.toSession("2026-12-07")!.mode, "flashcards");
});

test("alone: complete only once every task is over; the tasks that count are the ones that are over", () => {
  const p = alone([task("a"), task("b")]);
  p.answer("la mère");
  p.next();
  p.answer("x");
  assert.ok(!p.complete);
  assert.equal(p.answered.length, 1);
  p.answer("y");
  assert.ok(p.complete);
});

test("with Ibis: a task left open after a try counts as not right, and the test mode tells nothing", () => {
  const p = Practice.withIbis("kim", info("learn"));
  p.put(task("a"));
  p.answer("x");
  p.put(task("b"), "a");
  p.answer("la mère");
  assert.deepEqual(p.answered.map((r) => r.attempts.length), [1, 1]);
  p.finish();
  const s = p.toSession("2026-12-07", { summary: "Gut", stepId: "s-1" })!;
  assert.deepEqual([s.mode, s.correct, s.total, s.summary, s.stepId], ["tutor", 1, 2, "Gut", "s-1"]);
  assert.equal(s.tasks[1].taskId, "a"); // a variant counts for its task
  assert.deepEqual(p.takeEvents(), []); // Ibis was there: no event
});

test("a practice alone raises PracticeFinished once when it ends with answers", () => {
  const p = alone([task("a")]);
  p.answer("la mère");
  p.finish({ subjectName: "Französisch", covers: "" });
  p.finish({ subjectName: "Französisch", covers: "" });
  assert.deepEqual(p.takeEvents(), [{ type: "PracticeFinished", right: 1, total: 1, mode: "mixed", subjectName: "Französisch", covers: "" }]);
  const empty = alone([task("a")]);
  empty.finish({ subjectName: "Französisch", covers: "" });
  assert.deepEqual(empty.takeEvents(), []);
});

test("the file keeps everything (round trip), and an old current.json is read", () => {
  const p = alone([word("w1"), word("w2")], "flashcards");
  p.answer("x"); p.answer("y");
  p.next();
  const back = Practice.restore("kim", JSON.parse(JSON.stringify(p.toState())));
  assert.deepEqual(back.toState(), p.toState());
  assert.deepEqual([back.info.kind, back.left, back.shownCount], ["alone", 1, 2]);

  const old = { subjectId: "fr", mode: "learn", startedAt: "2026-12-01T10:00:00.000Z", topicId: "tp-a", again: { topicId: "tp-a" },
    finished: [{ shownId: "s1", task: task("a"), attempts: [{ ok: true, answer: "la mère" }], revealed: false }], current: null };
  const restored = Practice.restore("kim", old as never);
  assert.deepEqual([restored.info.kind, restored.info.mode, restored.info.topicIds, restored.answered.length], ["ibis", "learn", ["tp-a"], 1]);
  assert.deepEqual(restored.extra, { again: { topicId: "tp-a" } });
});
