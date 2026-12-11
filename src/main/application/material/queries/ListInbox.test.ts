import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FakeLocks, LIVE_CONVERSATIONS, RecordingEventLog } from '../../../../../test/fakes/goals.ts';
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

test('each job in the inbox carries the name a new subject for it would get', async () => {
  const { w, mediator } = setup();
  w.jobs.files.set('job-1', waitingJob('job-1', { subjectId: '', suggestedSubject: 'Mathe' }));
  w.jobs.files.set('job-2', waitingJob('job-2', { subjectId: '', topics: ['Brüche'] }));
  assert.deepEqual((await mediator.send(ListInboxQuery, { kidId: KID })).map((j) => j.newSubject).sort(), [
    'Brüche',
    'Mathe',
  ]);
});

test('a bad kid id is rejected', async () => {
  const { mediator } = setup();
  await assert.rejects(mediator.send(ListInboxQuery, { kidId: '../x' }));
});

test('each listed job says what the window may do with it', async () => {
  const { w, mediator } = setup();
  w.jobs.files.set('job-1', waitingJob('job-1'));
  const [job] = await mediator.send(ListInboxQuery, { kidId: KID });
  assert.deepEqual([job.actions.decide, job.actions.waitsForParents], ['approve', true]);
});
