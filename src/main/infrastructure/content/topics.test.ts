// topics.test.ts – The old topic code keeps no rule of its own.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
test("the old topic code keeps no rule of its own and knows neither goals.ts nor the composition root", () => {
  const source = fs.readFileSync(path.join(import.meta.dirname, "topics.ts"), "utf8");
  assert.doesNotMatch(source, /from "\.\/goals\.ts"|compositionRoot/);
  assert.doesNotMatch(source, /new KidError|throw /);
});
