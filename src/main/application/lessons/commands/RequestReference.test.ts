import assert from 'node:assert/strict';
import { test } from 'node:test';

import { KID, lessonWorld, newLesson, readySheet } from '../../../../../test/fakes/lessons.ts';
import { NO_SOURCE } from '../lessonPlace.ts';
import { RequestReferenceCommand } from './RequestReference.ts';

const ask = (w: ReturnType<typeof lessonWorld>, over: Record<string, string> = {}) =>
  w.mediator.send(RequestReferenceCommand, {
    kidId: KID,
    token: 't',
    topicId: 'tp-a',
    reason: 'Die Prüfung kommt.',
    ...over,
  });

test('a reference sheet is written by a background job with the lessons it does not cover yet', async () => {
  const w = lessonWorld();
  w.lessons.files.set(KID, [
    { ...newLesson('ls-1'), status: 'ready', progress: { solved: [] } },
    { ...newLesson('ls-2'), status: 'ready', progress: { solved: [] } },
  ]);
  w.references.files.set(KID, [readySheet({ versions: [{ ...readySheet().versions[0], lessonIds: ['ls-1'] }] })]);
  const queued = await ask(w, { focus: 'la oder le' });
  assert.equal(queued.status, 'writing');
  const job = w.job(queued.jobId!);
  assert.equal(job.kind, 'reference');
  assert.deepEqual(job.reference, {
    request: { reason: 'Die Prüfung kommt.', focus: 'la oder le' },
    lessonIds: ['ls-2'],
  });
  assert.ok(w.raised().some((e) => e.type === 'JobQueued'));
});

test('one sheet job per topic: a second request gets the open job', async () => {
  const w = lessonWorld();
  const first = await ask(w);
  assert.deepEqual(await ask(w), { status: 'writing', jobId: first.jobId });
  w.job(first.jobId!).status = 'waiting';
  assert.deepEqual(await ask(w), { status: 'waiting', jobId: first.jobId });
  assert.equal(w.referenceJobs().length, 1);
});

test('a topic without approved material gets no sheet', async () => {
  const w = lessonWorld();
  await assert.rejects(ask(w, { topicId: 'tp-b' }), { message: NO_SOURCE.forKid });
  assert.equal(w.referenceJobs().length, 0);
});

test('a request for a withdrawn sheet restarts it from all ready lessons', async () => {
  const w = lessonWorld();
  w.lessons.files.set(KID, [{ ...newLesson('ls-1'), status: 'ready', progress: { solved: [] } }]);
  w.references.files.set(KID, [
    readySheet({ status: 'withdrawn', versions: [{ ...readySheet().versions[0], lessonIds: ['ls-1'] }] }),
  ]);
  const queued = await ask(w);
  assert.deepEqual(w.job(queued.jobId!).reference, {
    request: { reason: 'Die Prüfung kommt.' },
    lessonIds: ['ls-1'],
    restart: true,
  });
});
