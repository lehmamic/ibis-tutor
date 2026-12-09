// progressDomain.test.ts – The rules of what a kid collects (domain/progress): streak, stars, badges, flashcard
// boxes and the subject level. No files, no UI.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ALL_RIGHT_BADGE, Progress, WEEK_BADGE, dayBefore } from "../src/main/domain/progress/Progress.ts";
import { cardAfter, isDue } from "../src/main/domain/progress/flashcards.ts";
import { subjectLevelAfter } from "../src/main/domain/progress/level.ts";
import { daysBetween } from "../src/shared/contracts/dates.ts";

const fresh = (over = {}) => Progress.restore("kim", { stars: 0, streak: 0, lastDay: null as string | null, badges: [] as string[], ...over });
const session = (stars: unknown, correct = 1, total = 2) => ({ stars, correct, total });

test("the day before crosses months and years", () => {
  assert.equal(dayBefore("2026-12-01"), "2026-11-30");
  assert.equal(dayBefore("2027-01-01"), "2026-12-31");
  assert.equal(dayBefore("2028-03-01"), "2028-02-29");
});

test("the streak: the same day keeps it, the next day adds one, a gap starts again", () => {
  const p = fresh();
  p.record(session(10), "2026-12-07");
  assert.deepEqual([p.state.streak, p.state.lastDay], [1, "2026-12-07"]);
  p.record(session(10), "2026-12-07");
  assert.equal(p.state.streak, 1);
  p.record(session(10), "2026-12-08");
  assert.equal(p.state.streak, 2);
  p.record(session(10), "2026-12-11");
  assert.equal(p.state.streak, 1);
});

test("a session brings 0 to 500 stars", () => {
  const p = fresh({ stars: 100 });
  p.record(session(-50), "2026-12-07");
  assert.equal(p.state.stars, 100);
  p.record(session(Number.NaN), "2026-12-07");
  assert.equal(p.state.stars, 100);
  p.record(session("lots"), "2026-12-07");
  assert.equal(p.state.stars, 100);
  p.record(session(9999), "2026-12-07");
  assert.equal(p.state.stars, 600);
  p.record(session(23), "2026-12-07");
  assert.equal(p.state.stars, 623);
});

test("the week badge comes once, after 7 days in a row", () => {
  const p = fresh({ streak: 5, lastDay: "2026-12-05" });
  p.record(session(1), "2026-12-06");
  assert.ok(!p.state.badges.includes(WEEK_BADGE));
  p.record(session(1), "2026-12-07");
  p.record(session(1), "2026-12-08");
  assert.deepEqual(p.state.badges.filter((b) => b === WEEK_BADGE), [WEEK_BADGE]);
});

test("«Alles richtig» only for a session with every task right and at least one task", () => {
  const p = fresh();
  p.record(session(0, 0, 0), "2026-12-07");
  assert.deepEqual(p.state.badges, []);
  p.record(session(15, 1, 2), "2026-12-07");
  assert.deepEqual(p.state.badges, []);
  p.record(session(30, 2, 2), "2026-12-07");
  p.record(session(30, 2, 2), "2026-12-07");
  assert.deepEqual(p.state.badges, [ALL_RIGHT_BADGE]);
});

test("a profile without badges (an older file) gets them", () => {
  const p = Progress.restore("kim", { stars: 0, streak: 0, lastDay: null, badges: undefined as unknown as string[] });
  p.record(session(15, 1, 1), "2026-12-07");
  assert.deepEqual(p.state.badges, [ALL_RIGHT_BADGE]);
});

test("a flashcard goes one box up when right (at most 5) and back to 0 when wrong", () => {
  let cards = cardAfter({}, "w", true, "2026-12-07");
  assert.deepEqual(cards.w, { box: 1, last: "2026-12-07" });
  for (let i = 0; i < 9; i++) cards = cardAfter(cards, "w", true, "2026-12-08");
  assert.equal(cards.w.box, 5);
  cards = cardAfter(cards, "w", false, "2026-12-09");
  assert.deepEqual(cards.w, { box: 0, last: "2026-12-09" });
  assert.deepEqual(cardAfter({ other: { box: 3, last: null } }, "w", true, "2026-12-07").other, { box: 3, last: null });
});

test("a flashcard rests as many days as its box says", () => {
  assert.ok(isDue(undefined, "2026-12-07", daysBetween));
  assert.ok(isDue({ box: 2, last: null }, "2026-12-07", daysBetween));
  assert.ok(!isDue({ box: 2, last: "2026-12-06" }, "2026-12-07", daysBetween));
  assert.ok(isDue({ box: 2, last: "2026-12-05" }, "2026-12-07", daysBetween));
});

test("the subject level moves at most one step, within 1 to 5", () => {
  assert.equal(subjectLevelAfter(2, 5), 3);
  assert.equal(subjectLevelAfter(3, 1), 2);
  assert.equal(subjectLevelAfter(3, 3), 3);
  assert.equal(subjectLevelAfter(5, 9), 5);
  assert.equal(subjectLevelAfter(1, -3), 1);
  assert.equal(subjectLevelAfter(2, Number.NaN), 2);
  assert.equal(subjectLevelAfter(2, 2.6), 3);
});
