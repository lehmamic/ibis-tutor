import assert from 'node:assert/strict';
import { test } from 'node:test';

import { KID, lessonWorld, newLesson } from '../../../../../test/fakes/lessons.ts';
import { NO_SOURCE } from '../lessonPlace.ts';
import { MAX_WAITING_LESSONS } from '../queueLesson.ts';
import { RequestLessonCommand } from './RequestLesson.ts';

const ask = (w: ReturnType<typeof lessonWorld>, over: Record<string, string> = {}) =>
  w.mediator.send(RequestLessonCommand, {
    kidId: KID,
    token: 't',
    topicId: 'tp-a',
    objective: 'Ich kann die Wörter der Familie.',
    reason: 'Das Thema ist neu.',
    ...over,
  });

test('a lesson is written by a background job with its request', async () => {
  const w = lessonWorld();
  const queued = await ask(w, { focus: 'la oder le' });
  assert.equal(queued.status, 'writing');
  const job = w.job(queued.jobId!);
  assert.equal(job.kind, 'lesson');
  assert.equal(job.topicId, 'tp-a');
  assert.deepEqual(job.lesson?.request, {
    objective: 'Ich kann die Wörter der Familie.',
    focus: 'la oder le',
    reason: 'Das Thema ist neu.',
  });
  assert.ok(w.raised().some((e) => e.type === 'JobQueued'));
});

test('the same request gets the ready lesson or the running job, not a second one', async () => {
  const w = lessonWorld();
  const first = await ask(w);
  assert.deepEqual(await ask(w), { status: 'writing', jobId: first.jobId });
  w.lessons.files.set(KID, [{ ...newLesson('ls-1'), status: 'ready', progress: { solved: [] } }]);
  assert.deepEqual(await ask(w), { status: 'ready', lessonId: 'ls-1' });
});

test('one lesson is written per topic at a time, and only a few may wait for the parents', async () => {
  const w = lessonWorld();
  await ask(w);
  await assert.rejects(ask(w, { objective: 'Etwas anderes' }), /schon eine Lektion/);
  for (const job of w.lessonJobs()) job.status = 'waiting';
  for (let i = 1; i < MAX_WAITING_LESSONS; i++) {
    const queued = await ask(w, { objective: `Ziel ${i}` });
    w.job(queued.jobId!).status = 'waiting';
  }
  await assert.rejects(ask(w, { objective: 'Noch eins' }), /warten schon Lektionen/);
});

test('a topic without approved material gets no lesson, an unknown topic is refused', async () => {
  const w = lessonWorld();
  await assert.rejects(ask(w, { topicId: 'tp-b' }), { message: NO_SOURCE.forKid });
  await assert.rejects(ask(w, { topicId: 'tp-x' }), /Dieses Thema gibt es nicht/);
  assert.equal(w.lessonJobs().length, 0);
});
