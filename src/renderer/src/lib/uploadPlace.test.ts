// uploadPlace.test.ts – Material uploaded from a page goes only to a subject and topic that are still there.
import { test } from "node:test";
import assert from "node:assert/strict";

test("material uploaded from a page goes only to a subject and topic that are still there", async () => {
  const { uploadPlace } = await import("./uploadPlace.ts");
  const subjects = [{ id: "ma", name: "Mathe", color: "", book: "", level: 1, stumblingBlocks: [], material: 0 }];
  const topics = [{ id: "tp-1", subject: "ma", name: "Brüche", status: "active" as const, created: "" }, { id: "tp-old", subject: "ma", name: "Alt", status: "active" as const, created: "", mergedInto: "tp-1" },
    { id: "tp-fr", subject: "fr", name: "Unité 2", status: "active" as const, created: "" }];
  assert.deepEqual(uploadPlace(subjects, topics, "ma", "tp-old")?.context, { subjectId: "ma", topicId: "tp-1" }); // merged: where it went
  assert.deepEqual(uploadPlace(subjects, topics, "ma", "tp-gone")?.context, { subjectId: "ma" });                 // gone: the subject only
  assert.deepEqual(uploadPlace(subjects, topics, "ma", "tp-fr")?.context, { subjectId: "ma" });                   // another subject's topic
  assert.equal(uploadPlace(subjects, topics, "gone", "tp-1"), null);
  assert.equal(uploadPlace(subjects, topics, undefined), null);
});
