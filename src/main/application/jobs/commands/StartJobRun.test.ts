import assert from 'node:assert/strict';
import { test } from 'node:test';

import { jobMediator } from '../../../../../test/fakes/practice.ts';
import { TOO_MANY_ATTEMPTS } from '../../../domain/material/MaterialJob.ts';
import { StartJobRunCommand } from './StartJobRun.ts';

const KID = 'kim';

test('a run is saved before Claude starts and hands the runner the job', async () => {
  const w = jobMediator({ status: 'running', attempts: 1, error: 'alt' });
  w.actor.actor = 'app';
  const job = await w.mediator.send(StartJobRunCommand, { kidId: KID, jobId: 'job-1' });
  assert.deepEqual([job?.status, job?.attempts], ['running', 2]);
  assert.deepEqual([w.job().attempts, w.job().error], [2, undefined]);
  assert.deepEqual(w.raised(), []);
});

test('a job that failed too often does not run again, and a job that is gone or not running does not start', async () => {
  const w = jobMediator({ status: 'running', attempts: 3 });
  w.actor.actor = 'app';
  const job = await w.mediator.send(StartJobRunCommand, { kidId: KID, jobId: 'job-1' });
  assert.equal(job?.status, 'failed');
  assert.deepEqual([w.job().status, w.job().error], ['failed', TOO_MANY_ATTEMPTS]);
  assert.equal(await w.mediator.send(StartJobRunCommand, { kidId: KID, jobId: 'job-1' }), null);
  assert.equal(await w.mediator.send(StartJobRunCommand, { kidId: KID, jobId: 'job-9' }), null);
  assert.ok(!w.jobs.files.has('job-9'));
});

test('a run starts on disk before Claude, and a run left from a crash comes back as resumed', async () => {
  const w = jobMediator({
    status: 'running',
    attempts: 1,
    run: {
      startedAt: '2026-12-11T09:00:00.000Z',
      step: 'writing',
      stepStartedAt: '2026-12-11T09:02:00.000Z',
      pages: 2,
      files: [{ file: 'a.jpg', state: 'read' }],
      steps: [],
    },
  });
  w.actor.actor = 'app';
  const job = await w.mediator.send(StartJobRunCommand, { kidId: KID, jobId: 'job-1' });
  assert.deepEqual(job?.run?.resumed, { step: 'writing' });
  assert.deepEqual([w.job().run?.step, w.job().run?.pages, w.job().run?.files[0].state], ['starting', 2, 'waiting']);
});
