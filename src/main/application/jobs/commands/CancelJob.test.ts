import assert from 'node:assert/strict';
import { test } from 'node:test';

import { jobMediator } from '../../../../../test/fakes/practice.ts';
import { CANCELLED } from '../../../domain/material/MaterialJob.ts';
import { CancelJobCommand } from './CancelJob.ts';
import { FailJobCommand } from './FailJob.ts';
import { StartJobRunCommand } from './StartJobRun.ts';

const KID = 'kim';

test('a running job can be cancelled: Claude stops, the job fails calmly and the later failure changes nothing', async () => {
  const w = jobMediator({ status: 'running', attempts: 0 });
  await w.mediator.send(StartJobRunCommand, { kidId: KID, jobId: 'job-1' });
  assert.equal(await w.mediator.send(CancelJobCommand, { kidId: KID, jobId: 'job-1' }), true);
  assert.deepEqual(w.cancelled, ['job-1']);
  assert.deepEqual(
    [w.job().status, w.job().error, w.job().timing?.outcome, w.job().run],
    ['failed', CANCELLED, 'cancelled', undefined],
  );
  w.actor.actor = 'app';
  assert.equal(await w.mediator.send(FailJobCommand, { kidId: KID, jobId: 'job-1', error: 'Abgebrochen.' }), false);
  assert.equal(w.job().timing?.outcome, 'cancelled');
});

test('a job that is not running is not cancelled', async () => {
  const w = jobMediator({ status: 'waiting' });
  assert.equal(await w.mediator.send(CancelJobCommand, { kidId: KID, jobId: 'job-1' }), false);
  assert.equal(await w.mediator.send(CancelJobCommand, { kidId: KID, jobId: 'job-9' }), false);
  assert.deepEqual(w.cancelled, []);
  assert.equal(w.job().status, 'waiting');
});
