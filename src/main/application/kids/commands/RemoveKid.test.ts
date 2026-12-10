// RemoveKid.test.ts – Deleting a kid through the real behaviors.
import { test } from "node:test";
import assert from "node:assert/strict";
import { RemoveKidCommand } from "./RemoveKid.ts";
import { appMediator } from "../../../../../test/fakes/app.ts";

test("deleting a kid stops its Ibis", async () => {
  const w = appMediator();
  w.actor.parentsOpen = true;
  await w.mediator.send(RemoveKidCommand, { kidId: "kim" });
  assert.deepEqual(w.stopped, ["kim"]);
  assert.equal(w.profiles.has("kim"), false);
});
