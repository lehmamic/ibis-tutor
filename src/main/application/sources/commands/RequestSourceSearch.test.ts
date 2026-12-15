import assert from 'node:assert/strict';
import { test } from 'node:test';

import { KID, sourceJob, sourceWorld } from '../../../../../test/fakes/sources.ts';
import { RequestSourceSearchCommand } from './RequestSourceSearch.ts';

const ask = { kidId: KID, token: 't1', subjectId: 'ma', topicId: 'tp-b', gap: 'Wie man Brüche kürzt' };

test('Ibis asks for a search: a running search job for the subject and topic, with the gap', async () => {
  const s = sourceWorld();
  s.w.actor.actor = 'ibis';
  const jobId = await s.mediator.send(RequestSourceSearchCommand, ask);
  const job = s.w.jobs.files.get(jobId)!;
  assert.equal(job.kind, 'source-search');
  assert.equal(job.status, 'running');
  assert.deepEqual([job.subjectId, job.topicId, job.search], ['ma', 'tp-b', { gap: 'Wie man Brüche kürzt' }]);
});

test('no search when the parents turned it off, while one runs, or while three finds wait', async () => {
  const s = sourceWorld();
  s.w.actor.actor = 'ibis';
  s.settings.on = false;
  await assert.rejects(s.mediator.send(RequestSourceSearchCommand, ask), /turned the web search off/);
  s.settings.on = true;
  await s.mediator.send(RequestSourceSearchCommand, ask);
  await assert.rejects(s.mediator.send(RequestSourceSearchCommand, ask), /still running/);

  const t = sourceWorld();
  t.w.actor.actor = 'ibis';
  for (const id of ['job-1', 'job-2', 'job-3']) t.put(sourceJob(id));
  await assert.rejects(t.mediator.send(RequestSourceSearchCommand, ask), /still wait for the parents/);
  await t.mediator.send(RequestSourceSearchCommand, { ...ask, topicId: undefined });
});

test('an unknown subject or a topic of another subject is refused', async () => {
  const s = sourceWorld();
  s.w.actor.actor = 'ibis';
  await assert.rejects(s.mediator.send(RequestSourceSearchCommand, { ...ask, subjectId: 'xx' }), /Unknown subject/);
  await assert.rejects(s.mediator.send(RequestSourceSearchCommand, { ...ask, topicId: 'tp-a' }), /Unknown topic/);
});
