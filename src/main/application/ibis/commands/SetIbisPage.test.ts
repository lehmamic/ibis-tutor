import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld, KID } from '../../../../../test/fakes/ibis.ts';
import { SetIbisPageCommand } from './SetIbisPage.ts';

test('the page the kid is on reaches the talk, an empty page means today', async () => {
  const w = ibisWorld();
  await w.as('kid').send(SetIbisPageCommand, { kidId: KID, page: 'plan' });
  assert.equal(w.talk.page(), 'plan');
  await w.as('kid').send(SetIbisPageCommand, { kidId: KID, page: '' });
  assert.equal(w.talk.page(), 'today');
  assert.deepEqual(w.locks.taken, []);
});
