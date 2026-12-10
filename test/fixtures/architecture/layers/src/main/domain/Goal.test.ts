// A test next to its file keeps no layer rule: it may use Node and the fakes in test/.
import { test } from "node:test";
import type { Goal } from "./Goal.ts";
import { fixedClock } from "../../../test/fakes/clock.ts";

test("a goal", () => {
  const goal: Partial<Goal> = {};
  void goal;
  void fixedClock;
});
