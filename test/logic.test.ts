// logic.test.js – Automatic checks for the "brain" of the app. Run them with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkWord, checkNumber } from "../src/renderer/src/lib/check.ts";
import { makeStudyPlan } from "../src/renderer/src/lib/studyPlan.ts";
import { nextDifficulty, updateCard, dueWords, levelFromStars } from "../src/renderer/src/lib/progress.ts";
import { daysBetween } from "../src/renderer/src/lib/dates.ts";
import { pickTasks, wordTask } from "../src/renderer/src/content/index.ts";
import type { Task } from "../src/shared/types.ts";

test("checkWord recognises typical mistakes", () => {
  assert.equal(checkWord("la soeur", ["la sœur"]).ok, true);
  assert.equal(checkWord("l oncle", ["l'oncle"]).ok, true);
  assert.equal(checkWord("le frére", ["le frère"]).tag, "Akzent");
  assert.equal(checkWord("la grand mère", ["la grand-mère"]).tag, "Bindestrich");
  assert.equal(checkWord("frère", ["le frère"]).tag, "Begleiter fehlt");
  assert.equal(checkWord("mon cousine", ["ma cousine"]).tag, "Begleiter verwechselt");
});

test("checkNumber accepts comma and trailing zeros", () => {
  assert.equal(checkNumber("1,40", "1.4").ok, true);
  assert.equal(checkNumber("0.098", "0.1").ok, false);
});

test("study plan respects free days and the daily limit", () => {
  const days = makeStudyPlan({ start: "2026-11-30", maxMinutes: 40, freeDays: [3, 6],
    appointments: [{ id: "1", type: "exam", subject: "fr", title: "Test", date: "2026-12-04" }, { id: "2", type: "homework", subject: "ma", title: "S. 31", date: "2026-12-02", minutes: 20 }],
    flashcardSubject: "fr" });
  for (const d of days) assert.ok(d.minutes <= 40);
  assert.equal(days.find((d) => d.date === "2026-12-02")?.items.length, 0); // Wednesday is free
  assert.ok(days.some((d) => d.items.some((i) => i.text === "Probeprüfung")));
});

test("difficulty goes up after two right and down after two wrong", () => {
  assert.equal(nextDifficulty(2, [true, true]).level, 3);
  assert.equal(nextDifficulty(2, [false, false]).level, 1);
  assert.equal(nextDifficulty(5, [true, true]).level, 5);
});

test("flashcards: right moves up a box, wrong goes back to box 1", () => {
  let cards = updateCard({}, "a", true, "2026-11-30");
  assert.equal(cards.a.box, 1);
  cards = updateCard(cards, "a", false, "2026-12-01");
  assert.equal(cards.a.box, 0);
  const words = [{ id: "a" }, { id: "b" }];
  assert.deepEqual(dueWords(words, cards, "2026-12-01", 2, daysBetween).map((w) => w.id), ["a", "b"]);
  assert.deepEqual(levelFromStars(820), { level: 3, rest: 20 });
});

test("a flashcard task accepts every right answer", () => {
  const task = wordTask({ id: "w1", subject: "fr", question: "die Mutter", answer: "la mère|la maman" });
  assert.equal(checkWord("la maman", task.solutions).ok, true);
  assert.equal(checkWord("la mere", task.solutions).tag, "Akzent");
});

test("pickTasks prefers the current level", () => {
  const tasks: Task[] = [1, 2, 3, 4, 5].flatMap((level) => Array.from({ length: 20 }, (_, i) => ({
    id: level + "-" + i, subject: "ma", topic: "x", level, kind: "number" as const, question: [], solutions: ["1"], explain: "", hint: "" })));
  const picked = pickTasks(tasks, 3, 40);
  const atLevel = picked.filter((t) => t.level === 3).length;
  assert.equal(picked.length, 40);
  assert.ok(atLevel > picked.filter((t) => t.level === 1).length);
});
