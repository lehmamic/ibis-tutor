// AddKid.test.ts – Adding a kid through the real behaviors.
import { test } from "node:test";
import assert from "node:assert/strict";
import { AddKidCommand } from "./AddKid.ts";
import { PARENTS_NEEDED } from "../../behaviors/AuthorizationBehavior.ts";
import { appMediator } from "../../../../../test/fakes/app.ts";

test("adding a kid needs the parents and makes the ticked subjects only", async () => {
  const w = appMediator();
  await assert.rejects(w.mediator.send(AddKidCommand, { nickname: "Lea" }), { message: PARENTS_NEEDED });
  w.actor.parentsOpen = true;
  const kid = await w.mediator.send(AddKidCommand, { nickname: "Lea Müller", subjects: ["fr", "nope", 3], maxMinutes: 500 });
  assert.match(kid.id, /^lea-mu-ller-/, "the same id rule as before");
  assert.equal(kid.maxMinutes, 120);
  assert.deepEqual(w.created[0].subjects.map((s) => (s as { id: string }).id), ["fr"]);
});
