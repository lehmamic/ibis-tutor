import assert from 'node:assert/strict';
import { test } from 'node:test';

import { jobMediator } from '../../../../../test/fakes/practice.ts';
import { FinishCheckJobCommand } from './FinishCheckJob.ts';

const KID = 'kim';

test('a checked worksheet closes its job with the count as title, once', async () => {
  const w = jobMediator({ status: 'running', kind: 'worksheet-check', title: 'Blatt A2B' });
  w.actor.actor = 'app';
  const finish = (title?: string) => w.mediator.send(FinishCheckJobCommand, { kidId: KID, jobId: 'job-1', title });
  assert.equal(await finish('Blatt A2B: 3 von 4 richtig'), true);
  assert.deepEqual([w.job().status, w.job().title], ['approved', 'Blatt A2B: 3 von 4 richtig']);
  assert.equal(await finish('anders'), false);
  assert.equal(w.job().title, 'Blatt A2B: 3 von 4 richtig');
  assert.deepEqual(w.raised(), []);
});
