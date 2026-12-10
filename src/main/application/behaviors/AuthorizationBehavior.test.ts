// AuthorizationBehavior.test.ts – Parents' requests need the open lock (ADR-002).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { z } from 'zod';

import { FakeActor } from '../../../../test/fakes/goals.ts';
import { KidError } from '../../domain/KidError.ts';
import { defineCommand } from '../abstractions/Mediator.ts';
import { kidId, text } from '../schemas.ts';
import { AuthorizationBehavior, PARENTS_NEEDED } from './AuthorizationBehavior.ts';

const Change = defineCommand()('Change', z.object({ kidId, title: text(5) }));

const ForParents = defineCommand()('ForParents', z.object({}), { access: 'parents' });

const Rename = defineCommand()('Rename', z.object({ age: z.number().optional() }), {
  access: (input) => (input.age !== undefined ? 'parents' : undefined),
});

const FirstPassword = defineCommand()('FirstPassword', z.object({}), {
  access: async (_input, context) => ((await context.hasPassword()) ? 'parents' : undefined),
});

const done = async (input: unknown) => input;

test("Authorization: a parents' request needs the open lock, keeps it open, and never runs for Ibis or the app", async () => {
  const actor = new FakeActor();
  const behavior = new AuthorizationBehavior(actor);
  await assert.rejects(
    behavior.handle(ForParents, {}, done),
    (e) => e instanceof KidError && e.message === PARENTS_NEEDED,
  );
  actor.parentsOpen = true;
  assert.equal(await behavior.handle(ForParents, 'ok', done), 'ok');
  assert.equal(actor.touched, 1);
  for (const who of ['ibis', 'app'] as const) {
    actor.actor = who;
    await assert.rejects(behavior.handle(ForParents, {}, done), new RegExp(PARENTS_NEEDED));
  }
  actor.parentsOpen = false;
  for (const who of ['kid', 'ibis', 'app'] as const) {
    actor.actor = who;
    assert.equal(await behavior.handle(Change, who, done), who, 'other requests run for everyone');
  }
});

test('Authorization: a rule may ask for the parents only for some inputs', async () => {
  const actor = new FakeActor();
  const behavior = new AuthorizationBehavior(actor);
  assert.deepEqual(await behavior.handle(Rename, {}, done), {});
  await assert.rejects(behavior.handle(Rename, { age: 12 }, done), new RegExp(PARENTS_NEEDED));
  actor.parentsOpen = true;
  assert.deepEqual(await behavior.handle(Rename, { age: 12 }, done), { age: 12 });
  assert.equal(actor.touched, 1);
});

test('Authorization: a rule may ask the context, e.g. open until the first password', async () => {
  const actor = new FakeActor();
  let password = false;
  const behavior = new AuthorizationBehavior(actor, {
    hasPassword: async () => password,
    isFirstStart: async () => !password,
    updateReady: () => false,
  });
  assert.equal(await behavior.handle(FirstPassword, 'first', done), 'first');
  password = true;
  await assert.rejects(behavior.handle(FirstPassword, {}, done), new RegExp(PARENTS_NEEDED));
  actor.parentsOpen = true;
  assert.equal(await behavior.handle(FirstPassword, 'again', done), 'again');
});

test('Authorization without a context treats a conditional rule strictly', async () => {
  const behavior = new AuthorizationBehavior(new FakeActor());
  await assert.rejects(behavior.handle(FirstPassword, {}, done), new RegExp(PARENTS_NEEDED));
});
