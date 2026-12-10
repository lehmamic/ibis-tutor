import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FakeLocks, RecordingEventLog } from '../../../../../test/fakes/goals.ts';
import { materialWorld } from '../../../../../test/fakes/materials.ts';
import { practiceWorld, waitingJob } from '../../../../../test/fakes/practice.ts';
import { createMediator, register } from '../../behaviors/createMediator.ts';
import { standardBehaviors } from '../../behaviors/index.ts';
import { ListInboxQuery, ListInboxQueryHandler } from './ListInbox.ts';

const KID = 'kim';

function setup() {
  const w = practiceWorld();
  const mw = materialWorld(w);
  const mediator = createMediator(
    [register(ListInboxQuery, new ListInboxQueryHandler(mw.materialDeps))],
    standardBehaviors({
      logger: { debug: () => {}, error: () => {} },
      actor: w.actor,
      folder: { missing: false, moving: false },
      locks: new FakeLocks(),
      participants: [],
      events: new RecordingEventLog(),
      eventHandlers: [],
    }),
  );
  return { w, mediator };
}

test('the inbox lists the jobs of the runner', async () => {
  const { w, mediator } = setup();
  assert.deepEqual(await mediator.send(ListInboxQuery, { kidId: KID }), []);
  w.jobs.files.set('job-1', waitingJob('job-1'));
  assert.deepEqual(
    (await mediator.send(ListInboxQuery, { kidId: KID })).map((j) => j.id),
    ['job-1'],
  );
});

test('a bad kid id is rejected', async () => {
  const { mediator } = setup();
  await assert.rejects(mediator.send(ListInboxQuery, { kidId: '../x' }));
});
