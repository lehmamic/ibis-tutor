import assert from 'node:assert/strict';
import { test } from 'node:test';

import { KID, lessonWorld, newLesson } from '../../../../../test/fakes/lessons.ts';
import type { Job, JobStatus } from '../../../domain/material/types.ts';
import { WriteLessonForNewMaterial } from './WriteLessonForNewMaterial.ts';

const approved = {
  type: 'MaterialApproved',
  title: 'Unité 2',
  subject: 'fr',
  tasks: 1,
  words: 1,
  by: 'parents',
} as const;

test('approved material of a topic with an objective gets a lesson written ahead, once', async () => {
  const w = lessonWorld();
  const handler = new WriteLessonForNewMaterial(w.deps);
  w.jobs.begin(KID);
  await handler.handle(KID, { ...approved, topicId: 'tp-a' });
  await handler.handle(KID, { ...approved, topicId: 'tp-a' });
  const queued = (await w.jobs.loadAll(KID)).filter((j) => j.kind === 'lesson');
  w.jobs.end(KID);
  assert.equal(queued.length, 1);
  assert.equal(queued[0].state.lesson?.request.objective, 'Ich kann die Wörter der Familie.');
});

test('no lesson without a topic, an objective or an approved source', async () => {
  const w = lessonWorld();
  const handler = new WriteLessonForNewMaterial(w.deps);
  w.jobs.begin(KID);
  await handler.handle(KID, approved);
  await handler.handle(KID, { ...approved, topicId: 'tp-b' });
  const queued = (await w.jobs.loadAll(KID)).filter((j) => j.kind === 'lesson');
  w.jobs.end(KID);
  assert.equal(queued.length, 0);
});

async function queuedAfterApproval(w: ReturnType<typeof lessonWorld>, deps = w.deps) {
  w.jobs.begin(KID);
  try {
    await new WriteLessonForNewMaterial(deps).handle(KID, { ...approved, topicId: 'tp-a' });
    return (await w.jobs.loadAll(KID)).filter((j) => j.kind === 'lesson').map((j) => j.state);
  } finally {
    w.jobs.end(KID);
  }
}

const OBJECTIVE = 'Ich kann die Wörter der Familie.';

function askedBefore(w: ReturnType<typeof lessonWorld>, status: JobStatus) {
  const job: Job = {
    id: 'job-1',
    kind: 'lesson',
    file: '',
    subjectId: 'fr',
    subject: 'Französisch',
    topicId: 'tp-a',
    title: `Lektion: ${OBJECTIVE}`,
    status,
    created: '2026-12-05T08:00:00.000Z',
    lesson: { request: { objective: OBJECTIVE, reason: 'Neues Material zu diesem Thema ist freigegeben.' } },
  };
  w.jobs.files.set(job.id, job);
}

const newJobs = async (w: ReturnType<typeof lessonWorld>) =>
  (await queuedAfterApproval(w)).filter((j) => j.id !== 'job-1');

test('a withdrawn lesson is not written again on new material', async () => {
  const w = lessonWorld();
  w.lessons.files.set(KID, [{ ...newLesson('l-1'), status: 'withdrawn', progress: { solved: [] } }]);
  assert.equal((await queuedAfterApproval(w)).length, 0);
});

test('a lesson job that failed or was rejected is not queued again on new material', async () => {
  for (const status of ['failed', 'rejected'] as const) {
    const w = lessonWorld();
    askedBefore(w, status);
    assert.equal((await newJobs(w)).length, 0, status);
  }
});

test('an approved lesson whose objective Claude reworded does not get written again', async () => {
  const w = lessonWorld();
  askedBefore(w, 'approved');
  w.lessons.files.set(KID, [
    { ...newLesson('l-1', { objective: 'Ich kenne die Familie.' }), status: 'ready', progress: { solved: [] } },
  ]);
  assert.equal((await newJobs(w)).length, 0);
});

test('new material queues the objective no lesson covers yet', async () => {
  const w = lessonWorld();
  w.topics.topics[0] = {
    ...w.topics.topics[0],
    objectives: ['Ich kann die Wörter der Familie.', 'Ich kann la und le.'],
  };
  w.lessons.files.set(KID, [{ ...newLesson('l-1'), status: 'ready', progress: { solved: [] } }]);
  const queued = await queuedAfterApproval(w);
  assert.equal(queued.length, 1);
  assert.equal(queued[0].lesson?.request.objective, 'Ich kann la und le.');
});

test('a failure while writing ahead is logged and never fails the approval', async () => {
  const w = lessonWorld();
  const broken = { ...w.deps, lessons: { ...w.deps.lessons, read: () => Promise.reject(new Error('disk')) } };
  assert.equal((await queuedAfterApproval(w, broken)).length, 0);
  assert.ok(w.logger.at('warn').some((e) => e.event === 'lesson.notWrittenAhead'));
});
