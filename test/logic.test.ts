// logic.test.js – Automatic checks for the "brain" of the app. Run them with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkWord, checkNumber } from "../src/main/domain/practice/checkAnswer.ts";
import { levelFromStars } from "../src/shared/views/progress.ts";
import { nextDifficulty } from "../src/main/domain/practice/Practice.ts";
import { cardAfter as updateCard, dueWords } from "../src/main/domain/progress/flashcards.ts";
import { addMonths, ago, daysBetween, monthGrid, weekOrder, weekStartOf } from "../src/shared/contracts/dates.ts";
import { pickTasks, wordTask } from "../src/main/application/content/pick.ts";
import type { Task } from "../src/shared/views/content.ts";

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

test("every gallery avatar is a safe, small SVG with its own id", async () => {
  const { AVATAR_GALLERY, DEFAULT_AVATAR, avatarUrl } = await import("../src/shared/views/avatars.ts");
  const { safeSvg } = await import("../src/main/infrastructure/claude/claude.ts");
  const all = AVATAR_GALLERY.flatMap((g) => g.avatars);
  assert.ok(all.length >= 12);
  assert.equal(new Set(all.map((a) => a.id)).size, all.length);
  for (const a of all) {
    assert.equal(safeSvg(a.svg), a.svg, a.id + " must pass the SVG check unchanged");
    assert.ok(a.svg.length < 12_000, a.id + " is too big");
  }
  assert.equal(DEFAULT_AVATAR, avatarUrl(all[0].svg));
});

test("weekOrder and weekStartOf follow the first day of the week", () => {
  assert.deepEqual(weekOrder(1), [1, 2, 3, 4, 5, 6, 0]);
  assert.deepEqual(weekOrder(0), [0, 1, 2, 3, 4, 5, 6]);
  assert.deepEqual(weekOrder(6), [6, 0, 1, 2, 3, 4, 5]);
  assert.equal(weekStartOf("2026-12-01", 1), "2026-11-30"); // Tuesday → Monday before
  assert.equal(weekStartOf("2026-11-30", 1), "2026-11-30"); // a Monday stays
  assert.equal(weekStartOf("2026-12-01", 0), "2026-11-29"); // → Sunday before
  assert.equal(weekStartOf("2026-12-05", 6), "2026-12-05"); // a Saturday stays
  assert.equal(weekStartOf("2026-12-04", 6), "2026-11-28"); // Friday → Saturday before
});

test("monthGrid shows six weeks starting on the Monday before the 1st", () => {
  const grid = monthGrid("2026-12-17"); // 1 December 2026 is a Tuesday
  assert.equal(grid.length, 42);
  assert.equal(grid[0], "2026-11-30");
  assert.equal(grid[1], "2026-12-01");
  assert.equal(monthGrid("2026-06-10")[0], "2026-06-01"); // 1 June 2026 is a Monday
  assert.equal(monthGrid("2026-12-17", 0)[0], "2026-11-29"); // weeks starting on Sunday
  assert.equal(monthGrid("2026-11-10", 0)[0], "2026-11-01"); // 1 November 2026 is a Sunday
  assert.equal(addMonths("2026-12-17", 1), "2027-01-01");
  assert.equal(addMonths("2026-01-31", -1), "2025-12-01");
});

test("ago says how long ago in short words", () => {
  const now = new Date(2026, 11, 1, 10, 0);
  const at = (d: Date) => d.toISOString();
  assert.equal(ago(at(new Date(2026, 11, 1, 9, 59, 30)), now), "gerade eben");
  assert.equal(ago(at(new Date(2026, 11, 1, 9, 56)), now), "vor 4 Min.");
  assert.equal(ago(at(new Date(2026, 11, 1, 7, 30)), now), "vor 2 Std.");
  assert.equal(ago(at(new Date(2026, 10, 30, 22, 0)), now), "gestern");
  assert.equal(ago(at(new Date(2026, 10, 3, 8, 0)), now), "3. Nov");
  assert.equal(ago(at(new Date(2025, 10, 3, 8, 0)), now), "3. Nov 2025");
  assert.equal(ago("kaputt", now), "");
});

test("material uploaded from a page goes only to a subject and topic that are still there", async () => {
  const { uploadPlace } = await import("../src/renderer/src/lib/uploadPlace.ts");
  const subjects = [{ id: "ma", name: "Mathe", color: "", book: "", level: 1, stumblingBlocks: [], material: 0 }];
  const topics = [{ id: "tp-1", subject: "ma", name: "Brüche", status: "active" as const, created: "" }, { id: "tp-old", subject: "ma", name: "Alt", status: "active" as const, created: "", mergedInto: "tp-1" },
    { id: "tp-fr", subject: "fr", name: "Unité 2", status: "active" as const, created: "" }];
  assert.deepEqual(uploadPlace(subjects, topics, "ma", "tp-old")?.context, { subjectId: "ma", topicId: "tp-1" }); // merged: where it went
  assert.deepEqual(uploadPlace(subjects, topics, "ma", "tp-gone")?.context, { subjectId: "ma" });                 // gone: the subject only
  assert.deepEqual(uploadPlace(subjects, topics, "ma", "tp-fr")?.context, { subjectId: "ma" });                   // another subject's topic
  assert.equal(uploadPlace(subjects, topics, "gone", "tp-1"), null);
  assert.equal(uploadPlace(subjects, topics, undefined), null);
});

test("an uploaded file shows the name the kid gave it, also for older uploads", async () => {
  const { savedName, uploadedName } = await import("../src/shared/contracts/material.ts");
  assert.equal(uploadedName(savedName("1733563200000-a1b2c3", 1, "2024-10-05_seite.jpg")), "2024-10-05_seite.jpg");
  assert.equal(uploadedName("1733563200000-2024-10-05_seite.jpg"), "2024-10-05_seite.jpg"); // saved before v7: only the time
});

test("each page of one material may bring its words and tasks", async () => {
  const { clean } = await import("../src/main/infrastructure/claude/clean.ts");
  const words = Array.from({ length: 450 }, (_, i) => ({ question: "w" + i, answer: "a" + i }));
  assert.equal(clean({ words }).words.length, 200);
  assert.equal(clean({ words }, 3).words.length, 450);
});

test("a PDF counts its pages, so many pages get more time and room", async () => {
  const { pdfPages } = await import("../src/main/infrastructure/jobs/pdfPages.ts");
  const pdf = (n: number) => Buffer.from("%PDF-1.4\n" + "1 0 obj << /Type /Pages /Count " + n + " >>\n" + Array.from({ length: n }, () => "<< /Type /Page /Parent 1 0 R >>").join("\n"));
  assert.equal(pdfPages(pdf(12)), 12);
  assert.equal(pdfPages(Buffer.from("%PDF-1.4\n<< /Linearized 1 >>\n<< /Count 7 /Kids [3 0 R] /Type /Pages >>\n<< /Type /Page >>\ntrailer << /Prev 1234 >>")), 7); // the page tree says it
  assert.equal(pdfPages(Buffer.from("%PDF-1.5\n<< /Type /ObjStm /N 40 >> stream ... << /Type /Page >>")), 10); // packed away: a guess
  assert.equal(pdfPages(Buffer.from("%PDF-1.4\n<< /Type /Page >>\ntrailer << /Prev 1234 >>")), 10);          // changed later: may hide pages
  assert.equal(pdfPages(Buffer.alloc(0)), 10);                                                                // nothing readable
});
