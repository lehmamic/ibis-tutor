import assert from 'node:assert/strict';
import { test } from 'node:test';

import { homeworkJob, homeworkTask } from '../../../../../test/fakes/homework.ts';
import { materialMediator } from '../../../../../test/fakes/materials.ts';
import type { Job } from '../../../domain/material/types.ts';
import { GetPhotoReadingQuery, NO_PHOTO, NOT_USABLE, STILL_READING } from './GetPhotoReading.ts';

function world(...jobs: Job[]) {
  const { w, mediator } = materialMediator();
  for (const job of jobs) w.jobs.files.set(job.id, job);
  return (jobId?: string) => mediator.send(GetPhotoReadingQuery, { kidId: 'kim', token: 't', jobId });
}

test('Ibis gets the transcription, the doubts, the own work and the words of the kid, before any approval', async () => {
  const task = homeworkTask('3 + 4 =', {
    reading: 'unsure',
    readingNote: '4 oder 9',
    work: '3 + 4 = 8',
    file: 'a.jpg',
  });
  const read = world(homeworkJob([], { homework: { ask: 'Nummer 1', reading: { tasks: [task] } } }));
  assert.deepEqual(await read(), {
    jobId: 'job-hw',
    title: 'Rechnen',
    ask: 'Nummer 1',
    tasks: [{ n: '1', question: '3 + 4 =', reading: 'unsure', readingNote: '4 oder 9', work: '3 + 4 = 8' }],
  });
});

test('without an id it is the newest open photo that can be used; an old one only by its id', async () => {
  const old = homeworkJob(['1 + 1 ='], { id: 'job-old', created: '2026-10-01T08:00:00.000Z' });
  const first = homeworkJob(['2 + 2 ='], { id: 'job-a', created: '2026-12-05T08:00:00.000Z', status: 'approved' });
  const second = homeworkJob(['3 + 3 ='], { id: 'job-b', created: '2026-12-06T08:00:00.000Z' });
  const later = { id: 'job-c', created: '2026-12-07T08:00:00.000Z', homework: {} };
  const failed = homeworkJob([], { ...later, status: 'failed' });
  const read = world(old, second, first, failed);
  assert.equal((await read()).jobId, 'job-b');
  assert.equal((await read('job-old')).jobId, 'job-old');
  await assert.rejects(world(old)(), { message: NO_PHOTO });
  const running = homeworkJob([], { ...later, status: 'running' });
  await assert.rejects(world(second, running)(), { message: STILL_READING });
});

test('a photo still being read, taken away, failed or of another kind is refused', async () => {
  await assert.rejects(world(homeworkJob([], { status: 'running', homework: {} }))(), { message: STILL_READING });
  await assert.rejects(world(homeworkJob(['1 + 1 ='], { status: 'failed' }))(), { message: NOT_USABLE });
  await assert.rejects(world(homeworkJob(['1 + 1 ='], { status: 'rejected' }))(), { message: NOT_USABLE });
  await assert.rejects(world(homeworkJob([], { status: 'failed', homework: {} }))(), { message: NOT_USABLE });
  await assert.rejects(world(homeworkJob(['1 + 1 ='], { kind: 'material' }))('job-hw'), { message: NO_PHOTO });
});
