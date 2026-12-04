// steppool.test.ts – What practising for a plan step or a goal covers (shared/topics.ts, practiceScope and scopePool),
// and the topic of a worksheet (sheetTopic).
import { test } from "node:test";
import assert from "node:assert/strict";
import { practiceScope, scopePool, sheetTopic } from "../src/shared/topics.ts";

const topics = [{ id: "tp-a", subject: "fr" }, { id: "tp-old", subject: "fr", mergedInto: "tp-a" }, { id: "tp-b", subject: "fr" }, { id: "tp-m", subject: "ma" }];
const items = [
  { id: "1", subject: "fr", topicId: "tp-a" }, { id: "2", subject: "fr", topicId: "tp-old" }, { id: "3", subject: "fr" }, { id: "4", subject: "ma", topicId: "tp-m" },
  { id: "5", subject: "fr", topicId: "tp-b" },
];
const subject = { items: [items[0], items[1], items[2], items[4]], topicIds: [] };

test("the scope: a step's own topic, else its goal's topics, else the whole subject", () => {
  assert.deepEqual(practiceScope({ topicId: "tp-a" }, { topicIds: ["tp-a", "tp-b"] }), ["tp-a"]);
  assert.deepEqual(practiceScope({}, { topicIds: ["tp-a", "tp-b"] }), ["tp-a", "tp-b"]);
  assert.deepEqual(practiceScope(undefined, { topicIds: ["tp-b"] }), ["tp-b"]); // a free sheet of a goal
  assert.deepEqual(practiceScope({}, {}), []);
});

test("a scope practises its items, merged ids included, when there are enough of them", () => {
  assert.deepEqual(scopePool(topics, "fr", ["tp-a"], items), { items: [items[0], items[1]], topicIds: ["tp-a"] });
  assert.deepEqual(scopePool(topics, "fr", ["tp-old"], items).topicIds, ["tp-a"]);
  assert.deepEqual(scopePool(topics, "fr", ["tp-a", "tp-b"], items), { items: [items[0], items[1], items[4]], topicIds: ["tp-a", "tp-b"] });
});

test("too few items, no scope, a gone topic or one of another subject: the whole subject", () => {
  assert.deepEqual(scopePool(topics, "fr", ["tp-a"], items, 3), subject);
  assert.deepEqual(scopePool(topics, "fr", [], items), subject);
  assert.deepEqual(scopePool(topics, "fr", ["tp-gone"], items), subject);
  assert.deepEqual(scopePool(topics, "fr", ["tp-m"], items), subject);
});

test("a sheet's topic: the one it was made with (merged ids lead on), else the one all its tasks come from", () => {
  assert.equal(sheetTopic(topics, { topicId: "tp-old", tasks: [] })?.id, "tp-a");
  assert.equal(sheetTopic(topics, { tasks: [{ topicId: "tp-a" }, { topicId: "tp-old" }] })?.id, "tp-a"); // an older sheet
  assert.equal(sheetTopic(topics, { tasks: [{ topicId: "tp-a" }, {}] }), undefined); // mixed
  assert.equal(sheetTopic(topics, { topicId: "tp-gone", tasks: [{ topicId: "tp-a" }] }), undefined); // the topic it was made with counts, even when gone
});
