// ValidationBehavior.test.ts – The Validation behavior hands on only the parsed input (ADR-002).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { z } from 'zod';

import { KidError } from '../../domain/KidError.ts';
import { defineCommand } from '../abstractions/Mediator.ts';
import { kidId, text } from '../schemas.ts';
import { ValidationBehavior } from './ValidationBehavior.ts';

const Change = defineCommand()('Change', z.object({ kidId, title: text(5) }));

const done = async (input: unknown) => input;

test('Validation hands the handler only the parsed input: clipped, without unknown fields', async () => {
  const behavior = new ValidationBehavior();
  assert.deepEqual(await behavior.handle(Change, { kidId: 'kim', title: '  Brüche ', extra: 1 }, done), {
    kidId: 'kim',
    title: 'Brüch',
  });
});

test('Validation refuses a broken kid id with an English message Claude can read', async () => {
  const behavior = new ValidationBehavior();
  let reached = false;
  await assert.rejects(
    behavior.handle(Change, { kidId: '../etc', title: 'x' }, async () => {
      reached = true;
    }),
    (e) => !(e instanceof KidError) && /^Invalid input for Change: kidId: a kid id has/.test((e as Error).message),
  );
  assert.equal(reached, false);
});
