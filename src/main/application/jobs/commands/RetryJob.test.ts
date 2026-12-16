import assert from 'node:assert/strict';
import { test } from 'node:test';

import { readySheet } from '../../../../../test/fakes/lessons.ts';
import { materialMediator } from '../../../../../test/fakes/materials.ts';
import { waitingJob } from '../../../../../test/fakes/practice.ts';
import { REFERENCE_JOB_OPEN, REFERENCE_WITHDRAWN, RetryJobCommand } from './RetryJob.ts';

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

test('a failed sheet job is not retried while another sheet job of its topic is open', async () => {
  const { w, mediator, started } = materialMediator();
  const reference = { request: { reason: 'neu' }, lessonIds: [] };
  w.jobs.files.set('job-f', {
    ...waitingJob('job-f'),
    kind: 'reference',
    status: 'failed',
    error: 'kaputt',
    topicId: 'tp-a',
    reference,
  });
  w.jobs.files.set('job-o', {
    ...waitingJob('job-o'),
    kind: 'reference',
    status: 'running',
    topicId: 'tp-a',
    reference,
  });
  await assert.rejects(mediator.send(RetryJobCommand, { kidId: KID, jobId: 'job-f' }), {
    message: REFERENCE_JOB_OPEN.forKid,
  });
  assert.equal(w.jobs.files.get('job-f')!.status, 'failed');
  w.jobs.files.set('job-o', { ...w.jobs.files.get('job-o')!, status: 'approved' });
  await mediator.send(RetryJobCommand, { kidId: KID, jobId: 'job-f' });
  assert.deepEqual(started, ['job-f']);
});

test('a failed sheet job is not retried after the sheet was withdrawn, only a restart is', async () => {
  const { w, mediator, started } = materialMediator();
  w.references.files.set(KID, [readySheet({ status: 'withdrawn' })]);
  const failed = (id: string, restart?: true) => ({
    ...waitingJob(id),
    kind: 'reference' as const,
    status: 'failed' as const,
    error: 'kaputt',
    topicId: 'tp-a',
    reference: { request: { reason: 'neu' }, lessonIds: [], ...(restart ? { restart } : {}) },
  });
  w.jobs.files.set('job-f', failed('job-f'));
  await assert.rejects(mediator.send(RetryJobCommand, { kidId: KID, jobId: 'job-f' }), {
    message: REFERENCE_WITHDRAWN.forKid,
  });
  assert.equal(w.jobs.files.get('job-f')!.status, 'failed');
  w.jobs.files.set('job-r', failed('job-r', true));
  await mediator.send(RetryJobCommand, { kidId: KID, jobId: 'job-r' });
  assert.deepEqual(started, ['job-r']);
});
