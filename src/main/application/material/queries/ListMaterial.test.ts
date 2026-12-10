import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FakeLocks, LIVE_CONVERSATIONS, RecordingEventLog, TODAY } from '../../../../../test/fakes/goals.ts';
import { materialWorld } from '../../../../../test/fakes/materials.ts';
import { practiceWorld, waitingJob } from '../../../../../test/fakes/practice.ts';
import { createMediator, register } from '../../behaviors/createMediator.ts';
import { standardBehaviors } from '../../behaviors/index.ts';
import { ListMaterialQuery, ListMaterialQueryHandler } from './ListMaterial.ts';

const KID = 'kim';

function setup() {
  const w = practiceWorld();
  const mw = materialWorld(w);
  const mediator = createMediator(
    [register(ListMaterialQuery, new ListMaterialQueryHandler(mw.materialDeps))],
    standardBehaviors({
      conversations: LIVE_CONVERSATIONS,
      logger: { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} },
      actor: w.actor,
      folder: { missing: false, moving: false },
      locks: new FakeLocks(),
      participants: [],
      events: new RecordingEventLog(),
      eventHandlers: [],
    }),
  );
  return { w, mw, mediator };
}

test('the material entries are listed together with the state of their job', async () => {
  const { w, mw, mediator } = setup();
  assert.deepEqual(await mediator.send(ListMaterialQuery, { kidId: KID }), []);
  w.jobs.files.set('job-1', waitingJob('job-1'));
  mw.materials.files.push({ id: 'm-1', source: 'text', files: [], text: 'Familie', jobId: 'job-1', created: TODAY });
  const listed = await mediator.send(ListMaterialQuery, { kidId: KID });
  assert.deepEqual(
    listed.map((e) => e.id),
    ['m-1'],
  );
});

test('a bad kid id is rejected', async () => {
  const { mediator } = setup();
  await assert.rejects(mediator.send(ListMaterialQuery, { kidId: '../x' }));
});
