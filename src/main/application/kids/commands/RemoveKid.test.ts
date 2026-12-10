// RemoveKid.test.ts – Deleting a kid through the real behaviors.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { appMediator } from '../../../../../test/fakes/app.ts';
import { RemoveKidCommand } from './RemoveKid.ts';

test('deleting a kid stops its Ibis', async () => {
  const w = appMediator();
  w.actor.parentsOpen = true;
  await w.mediator.send(RemoveKidCommand, { kidId: 'kim' });
  assert.deepEqual(w.stopped, ['kim']);
  assert.equal(w.profiles.has('kim'), false);
});
