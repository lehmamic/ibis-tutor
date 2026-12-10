import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld, KID } from '../../../../../test/fakes/ibis.ts';
import { OpenIbisCommand } from './OpenIbis.ts';

test('opening Ibis opens the panel on the page and returns its view', async () => {
  const w = ibisWorld();
  const view = await w.as('kid').send(OpenIbisCommand, { kidId: KID, page: 'subjects' });
  assert.deepEqual(w.host.opened, ['subjects']);
  assert.equal(view.owner, 'talk');
  assert.deepEqual(w.locks.taken, []);
});

test('opening Ibis during a practice shows the practice', async () => {
  const w = ibisWorld();
  await w.start();
  assert.equal((await w.as('kid').send(OpenIbisCommand, { kidId: KID, page: '' })).owner, 'practice');
  assert.deepEqual(w.host.opened, ['today']);
});
