import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld, KID } from '../../../../../test/fakes/ibis.ts';
import { GetIbisViewQuery } from './GetIbisView.ts';

test('the view of the panel belongs to the talk, and to the practice while one runs', async () => {
  const w = ibisWorld();
  assert.equal((await w.as('kid').send(GetIbisViewQuery, { kidId: KID })).owner, 'talk');
  await w.start();
  assert.equal((await w.as('kid').send(GetIbisViewQuery, { kidId: KID })).owner, 'practice');
});
