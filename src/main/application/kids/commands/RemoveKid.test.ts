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

test("deleting a kid releases its pending template versions in the shared library, not another kid's", async () => {
  const w = appMediator();
  w.actor.parentsOpen = true;
  w.library.pending('rt-1', 'job-1', 'kim');
  w.library.pending('rt-2', 'job-2', 'default');
  await w.mediator.send(RemoveKidCommand, { kidId: 'kim' });
  assert.deepEqual(
    w.library.file.templates.map((t) => t.versions[0].status),
    ['rejected', 'pending'],
  );
});
