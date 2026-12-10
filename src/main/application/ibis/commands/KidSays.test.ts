import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld, KID } from '../../../../../test/fakes/ibis.ts';
import { KidSaysCommand } from './KidSays.ts';

test('what the kid says goes to Ibis with the page, clipped, without locking the kid data', async () => {
  const w = ibisWorld();
  await w.as('kid').send(KidSaysCommand, { kidId: KID, text: '  Hallo Ibis  ', page: 'plan' });
  await w.as('kid').send(KidSaysCommand, { kidId: KID, text: 'x'.repeat(600), page: '' });
  assert.deepEqual(w.host.heard, [
    { text: 'Hallo Ibis', page: 'plan' },
    { text: 'x'.repeat(500), page: 'today' },
  ]);
  assert.deepEqual(w.locks.taken, []);
});
