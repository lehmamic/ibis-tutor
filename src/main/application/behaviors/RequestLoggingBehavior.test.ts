// RequestLoggingBehavior.test.ts – What the RequestLogging behavior logs and how it turns errors into messages (ADR-002).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { z } from 'zod';

import { FakeActor } from '../../../../test/fakes/goals.ts';
import { KidError } from '../../domain/KidError.ts';
import { RuleError } from '../../domain/RuleError.ts';
import { defineCommand } from '../abstractions/Mediator.ts';
import { kidId, text } from '../schemas.ts';
import { RequestLoggingBehavior } from './RequestLoggingBehavior.ts';

const Change = defineCommand()('Change', z.object({ kidId, title: text(5) }));

const done = async (input: unknown) => input;

const fail = (error: unknown) => async () => {
  throw error;
};

function logging(actor: FakeActor) {
  const logged: string[] = [];
  const behavior = new RequestLoggingBehavior(
    { debug: (m) => logged.push('debug ' + m), error: (m) => logged.push('error ' + m) },
    actor,
  );
  return { behavior, logged };
}

test('RequestLogging logs a bug of the program, not a message for the kid, and passes both on', async () => {
  const actor = new FakeActor();
  const { behavior, logged } = logging(actor);
  const bug = new Error('boom');
  await assert.rejects(behavior.handle(Change, {}, fail(bug)), (e) => e === bug);
  await assert.rejects(behavior.handle(Change, {}, fail(new KidError('Nein.'))), /Nein\./);
  assert.equal(logged.filter((l) => l.startsWith('error')).length, 1);
  assert.match(
    logged.find((l) => l.startsWith('error'))!,
    /\[Change\] by kid failed/,
  );
  assert.equal(await behavior.handle(Change, 7, done), 7);
  assert.match(logged.at(-1)!, /^debug \[Change\] by kid in \d+ ms$/);
});

test('RequestLogging turns a broken rule into German for the kid and the app, and into English for Ibis', async () => {
  const actor = new FakeActor();
  const { behavior, logged } = logging(actor);
  const rule = new RuleError('Geht nicht.', 'Not allowed.');
  for (const who of ['kid', 'app'] as const) {
    actor.actor = who;
    await assert.rejects(
      behavior.handle(Change, {}, fail(rule)),
      (e) => e instanceof KidError && e.message === 'Geht nicht.',
    );
  }
  actor.actor = 'ibis';
  await assert.rejects(
    behavior.handle(Change, {}, fail(rule)),
    (e) => !(e instanceof KidError) && (e as Error).message === 'Not allowed.',
  );
  await assert.rejects(behavior.handle(Change, {}, fail(new Error('Unknown topic x.'))), /Unknown topic/);
  assert.equal(
    logged.filter((l) => l.startsWith('error')).length,
    0,
    "Ibis' wrong calls go back to Claude, they are no bugs",
  );
});
