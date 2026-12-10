// createMediator.test.ts – The mediator finds the handler and runs every request through the behaviors in order.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { z } from 'zod';

import { FakeActor, FakeLocks, RecordingEventLog } from '../../../../test/fakes/goals.ts';
import { defineCommand, defineQuery } from '../abstractions/Mediator.ts';
import type { Behavior } from './Behavior.ts';
import { createMediator, register } from './createMediator.ts';
import { standardBehaviors } from './index.ts';

const Echo = defineQuery<string>()('Echo', z.object({ text: z.string() }));

const Unknown = defineCommand()('Unknown', z.object({}));

const tracing = (name: string, seen: string[]): Behavior => ({
  handle: (_type, input, next) => {
    seen.push(name);
    return next({ ...(input as object), [name]: true });
  },
});

test('a request runs through the behaviors in the given order, then the handler gets what the last one passed on', async () => {
  const seen: string[] = [];
  let got: unknown;
  const mediator = createMediator(
    [
      register(Echo, {
        handle: async (input) => {
          got = input;
          return input.text;
        },
      }),
    ],
    [tracing('a', seen), tracing('b', seen)],
  );
  assert.equal(await mediator.send(Echo, { text: 'hi' }), 'hi');
  assert.deepEqual(seen, ['a', 'b']);
  assert.deepEqual(got, { text: 'hi', a: true, b: true });
});

test('a request without a handler fails clearly, and a request type gets one handler only', async () => {
  const mediator = createMediator([], []);
  await assert.rejects(mediator.send(Unknown, {}), /No handler for Unknown/);
  const handler = { handle: async () => 'x' };
  assert.throws(() => createMediator([register(Echo, handler), register(Echo, handler)], []), /Two handlers for Echo/);
});

test('the standard chain has the order of ADR-002', () => {
  const behaviors = standardBehaviors({
    logger: { debug: () => {}, error: () => {} },
    actor: new FakeActor(),
    folder: { missing: false, moving: false },
    locks: new FakeLocks(),
    participants: [],
    events: new RecordingEventLog(),
  });
  assert.deepEqual(
    behaviors.map((b) => b.constructor.name),
    [
      'RequestLoggingBehavior',
      'DataFolderBehavior',
      'ValidationBehavior',
      'AuthorizationBehavior',
      'UnitOfWorkBehavior',
    ],
  );
});
