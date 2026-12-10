import assert from 'node:assert/strict';
import { test } from 'node:test';

import { z } from 'zod';

import { KidError } from '../../domain/KidError.ts';
import { defineCommand } from '../abstractions/Mediator.ts';
import { forKid, kidId, text } from '../schemas.ts';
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

test('Validation turns a check marked for the kid into a kid message', async () => {
  const Photo = defineCommand()(
    'Photo',
    z.object({ kidId, size: z.number().refine((n) => n < 10, forKid('Das Foto ist zu gross.')) }),
  );
  await assert.rejects(
    new ValidationBehavior().handle(Photo, { kidId: 'kim', size: 20 }, done),
    (e) => e instanceof KidError && e.message === 'Das Foto ist zu gross.',
  );
});

test('Validation keeps the English message when a kid check fails next to a broken input', async () => {
  const Photo = defineCommand()(
    'Photo',
    z.object({ kidId, size: z.number().refine((n) => n < 10, forKid('Das Foto ist zu gross.')) }),
  );
  await assert.rejects(
    new ValidationBehavior().handle(Photo, { kidId: '../etc', size: 20 }, done),
    (e) =>
      !(e instanceof KidError) &&
      /^Invalid input for Photo: kidId: .*size: Das Foto ist zu gross\./.test((e as Error).message),
  );
});
