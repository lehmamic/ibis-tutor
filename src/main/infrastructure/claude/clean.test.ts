// clean.test.ts – What Claude read from material is cleaned and limited.
import { test } from "node:test";
import assert from "node:assert/strict";

test("each page of one material may bring its words and tasks", async () => {
  const { clean } = await import("./clean.ts");
  const words = Array.from({ length: 450 }, (_, i) => ({ question: "w" + i, answer: "a" + i }));
  assert.equal(clean({ words }).words.length, 200);
  assert.equal(clean({ words }, 3).words.length, 450);
});
