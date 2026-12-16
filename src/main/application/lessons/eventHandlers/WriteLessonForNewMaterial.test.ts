import assert from 'node:assert/strict';
import { test } from 'node:test';

import { KID, lessonWorld } from '../../../../../test/fakes/lessons.ts';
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
