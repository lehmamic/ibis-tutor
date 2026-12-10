import assert from 'node:assert/strict';
import { test } from 'node:test';

import { z } from 'zod';

import { FakeActor, LIVE_CONVERSATIONS } from '../../../../test/fakes/goals.ts';
import { KidError } from '../../domain/KidError.ts';
import { defineCommand } from '../abstractions/Mediator.ts';
import { kidId, text } from '../schemas.ts';
import { AuthorizationBehavior, PARENTS_NEEDED } from './AuthorizationBehavior.ts';

const Change = defineCommand()('Change', z.object({ kidId, title: text(5) }));

const ForParents = defineCommand()('ForParents', z.object({}), { access: 'parents' });

const ReadQuietly = defineCommand()('ReadQuietly', z.object({}), { access: () => 'parentsQuiet' });

const Rename = defineCommand()('Rename', z.object({ age: z.number().optional() }), {
  access: (input) => (input.age !== undefined ? 'parents' : undefined),
});

const FirstPassword = defineCommand()('FirstPassword', z.object({}), {
  access: async (_input, context) => ((await context.hasPassword()) ? 'parents' : undefined),
});

const done = async (input: unknown) => input;

test("Authorization: a parents' request needs the open lock, keeps it open, and never runs for Ibis or the app", async () => {
  const actor = new FakeActor();
  const behavior = new AuthorizationBehavior(actor, LIVE_CONVERSATIONS);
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
    const input = { kidId: 'kim', token: 't-live' };
    assert.deepEqual(await behavior.handle(Change, input, done), input, 'other requests run for everyone');
  }
});

test("Authorization: a quiet parents' request needs the open lock but does not keep it open", async () => {
  const actor = new FakeActor();
  const behavior = new AuthorizationBehavior(actor, LIVE_CONVERSATIONS);
  await assert.rejects(behavior.handle(ReadQuietly, {}, done), new RegExp(PARENTS_NEEDED));
  actor.parentsOpen = true;
  assert.equal(await behavior.handle(ReadQuietly, 'ok', done), 'ok');
  assert.equal(actor.touched, 0);
  actor.actor = 'ibis';
  await assert.rejects(behavior.handle(ReadQuietly, {}, done), new RegExp(PARENTS_NEEDED));
});

test('Authorization: a rule may ask for the parents only for some inputs', async () => {
  const actor = new FakeActor();
  const behavior = new AuthorizationBehavior(actor, LIVE_CONVERSATIONS);
  assert.deepEqual(await behavior.handle(Rename, {}, done), {});
  await assert.rejects(behavior.handle(Rename, { age: 12 }, done), new RegExp(PARENTS_NEEDED));
  actor.parentsOpen = true;
  assert.deepEqual(await behavior.handle(Rename, { age: 12 }, done), { age: 12 });
  assert.equal(actor.touched, 1);
});

test('Authorization: a rule may ask the context, e.g. open until the first password', async () => {
  const actor = new FakeActor();
  let password = false;
  const behavior = new AuthorizationBehavior(actor, LIVE_CONVERSATIONS, {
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
  const behavior = new AuthorizationBehavior(new FakeActor(), LIVE_CONVERSATIONS);
  await assert.rejects(behavior.handle(FirstPassword, {}, done), new RegExp(PARENTS_NEEDED));
});

test('Authorization: a request from Ibis needs the token of a live conversation of that kid', async () => {
  const actor = new FakeActor();
  const live = new Set(['kim/t-live']);
  const behavior = new AuthorizationBehavior(actor, {
    isLive: (token, kid) => live.has(`${kid}/${token}`),
  });
  const input = { kidId: 'kim', title: 'x' };
  actor.actor = 'ibis';
  assert.deepEqual(await behavior.handle(Change, { ...input, token: 't-live' }, done), { ...input, token: 't-live' });
  await assert.rejects(behavior.handle(Change, input, done), /conversation has ended/);
  await assert.rejects(behavior.handle(Change, { ...input, token: 't-ended' }, done), /conversation has ended/);
  await assert.rejects(behavior.handle(Change, { kidId: 'sam', token: 't-live' }, done), /conversation has ended/);
  for (const who of ['kid', 'app'] as const) {
    actor.actor = who;
    assert.deepEqual(await behavior.handle(Change, input, done), input);
  }
});
