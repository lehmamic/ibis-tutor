import assert from 'node:assert/strict';
import { test } from 'node:test';

import { KID, representationWorld } from '../../../../../test/fakes/representationWorld.ts';
import { GetTaskOriginalQuery } from './GetTaskOriginal.ts';

test('the crop of a task and of its variants comes as a picture; a task without one gets none', async () => {
  const w = representationWorld();
  w.addTask({ id: 't-1', original: 'job-1-0.png' });
  w.addTask({ id: 't-2' });
  w.material.originals.set('job-1-0.png', new Uint8Array([1]));
  assert.match((await w.mediator.send(GetTaskOriginalQuery, { kidId: KID, taskId: 't-1' }))!, /^data:image\/png/);
  assert.match((await w.mediator.send(GetTaskOriginalQuery, { kidId: KID, taskId: 't-1~v2' }))!, /^data:image\/png/);
  assert.equal(await w.mediator.send(GetTaskOriginalQuery, { kidId: KID, taskId: 't-2' }), null);
  assert.equal(await w.mediator.send(GetTaskOriginalQuery, { kidId: KID, taskId: 't-9' }), null);
});
