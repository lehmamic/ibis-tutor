import assert from 'node:assert/strict';
import { test } from 'node:test';

import { materialMediator } from '../../../../../test/fakes/materials.ts';
import { waitingJob } from '../../../../../test/fakes/practice.ts';
import { RetryJobCommand } from './RetryJob.ts';

const KID = 'kim';

test('a retry starts a failed job again and leaves a waiting job alone', async () => {
  const { w, mediator, started } = materialMediator();
  w.jobs.files.set('job-f', { ...waitingJob('job-f'), status: 'failed', error: 'kaputt', attempts: 3 });
  w.jobs.files.set('job-w', waitingJob('job-w'));
  await mediator.send(RetryJobCommand, { kidId: KID, jobId: 'job-w' });
  await mediator.send(RetryJobCommand, { kidId: KID, jobId: 'job-f' });
  assert.deepEqual(started, ['job-f']);
  const failed = w.jobs.files.get('job-f')!;
  assert.deepEqual([failed.status, failed.attempts, failed.error], ['running', 0, undefined]);
  assert.equal(w.jobs.files.get('job-w')!.status, 'waiting');
});

test('a retry of an unknown job changes nothing', async () => {
  const { w, mediator, started } = materialMediator();
  assert.equal(await mediator.send(RetryJobCommand, { kidId: KID, jobId: 'job-x' }), true);
  assert.equal(w.jobs.files.size, 0);
  assert.equal(started.length, 0);
});
