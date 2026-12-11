import assert from 'node:assert/strict';
import { test } from 'node:test';

import { z } from 'zod';

import { FakeActor } from '../../../../test/fakes/goals.ts';
import { MemoryLogger } from '../../../../test/fakes/MemoryLogger.ts';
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

const STEP_MS = 5;

function logging(actor: FakeActor) {
  const logger = new MemoryLogger();
  let at = 0;
  const behavior = new RequestLoggingBehavior(logger, actor, { millis: () => (at += STEP_MS) });
  const logged = {
    filter: (keep: (line: string) => boolean) =>
      logger.entries.map((e) => `${e.level} ${e.event} ${JSON.stringify(e.fields)}`).filter(keep),
  };
  return { behavior, logged, logger };
}

test('RequestLogging logs a bug of the program, not a message for the kid, and passes both on', async () => {
  const actor = new FakeActor();
  const { behavior, logger } = logging(actor);
  const bug = new Error('boom');
  await assert.rejects(behavior.handle(Change, {}, fail(bug)), (e) => e === bug);
  await assert.rejects(behavior.handle(Change, {}, fail(new KidError('Nein.'))), /Nein\./);
  const [failed] = logger.at('error');
  assert.equal(logger.at('error').length, 1);
  assert.equal(failed.event, 'request.failed');
  assert.equal(failed.error, bug);
  assert.deepEqual(failed.fields, { request: 'Change', actor: 'kid', durationMs: STEP_MS });
  assert.equal(await behavior.handle(Change, 7, done), 7);
  await behavior.handle(Change, { kidId: 'kim', title: 'secret answer' }, done);
  const last = logger.entries.at(-1)!;
  assert.equal(last.event, 'request.done');
  assert.equal(last.fields?.durationMs, STEP_MS);
  assert.doesNotMatch(JSON.stringify(logger.entries), /secret answer/, 'the input of a request is never logged');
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
