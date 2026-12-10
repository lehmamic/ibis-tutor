import assert from 'node:assert/strict';
import { test } from 'node:test';

import { jobMediator } from '../../../../../test/fakes/practice.ts';
import { FailJobCommand } from './FailJob.ts';

const KID = 'kim';

const fail = (w: ReturnType<typeof jobMediator>, jobId = 'job-1') =>
  w.mediator.send(FailJobCommand, { kidId: KID, jobId, error: 'Claude hat kein lesbares Ergebnis geliefert.' });

test('a failed run keeps its error for the inbox and tells Ibis nothing', async () => {
  const w = jobMediator({ status: 'running' });
  w.actor.actor = 'app';
  assert.equal(await fail(w), true);
  assert.deepEqual([w.job().status, w.job().error], ['failed', 'Claude hat kein lesbares Ergebnis geliefert.']);
  assert.deepEqual(w.raised(), []);
  assert.equal(await fail(w), false);
  assert.equal(await fail(w, 'job-9'), false);
  assert.ok(!w.jobs.files.has('job-9'));
});

test('material forgets a topic that is gone, exercises keep theirs so a retry fails instead of covering more', async () => {
  const material = jobMediator({ status: 'running', topicId: 'tp-gone' });
  material.actor.actor = 'app';
  await fail(material);
  assert.equal(material.job().topicId, undefined);

  const exercises = jobMediator({ status: 'running', kind: 'exercises', topicId: 'tp-gone' });
  exercises.actor.actor = 'app';
  await fail(exercises);
  assert.equal(exercises.job().topicId, 'tp-gone');
});
