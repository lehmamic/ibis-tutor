import assert from 'node:assert/strict';
import { test } from 'node:test';

import { jobMediator } from '../../../../../test/fakes/practice.ts';
import { RecordJobProgressCommand } from './RecordJobProgress.ts';
import { StartJobRunCommand } from './StartJobRun.ts';

const KID = 'kim';

test('a step of a running job is saved, a step that changes nothing or a job that is not running is not', async () => {
  const w = jobMediator({ status: 'running', attempts: 0 });
  w.actor.actor = 'app';
  const step = (activity: Record<string, unknown>, jobId = 'job-1') =>
    w.mediator.send(RecordJobProgressCommand, { kidId: KID, jobId, activity });
  assert.equal(await step({ type: 'answer' }), false);
  await w.mediator.send(StartJobRunCommand, { kidId: KID, jobId: 'job-1' });
  assert.equal(await step({ type: 'files', files: ['a.jpg', 'b.jpg'], pages: 2 }), true);
  assert.equal(await step({ type: 'read', file: 'a.jpg' }), true);
  assert.equal(await step({ type: 'skill', name: 'ibis:material' }), false);
  assert.deepEqual([w.job().run?.step, w.job().run?.files.map((f) => f.state)], ['reading', ['reading', 'waiting']]);
  assert.equal(await step({ type: 'answer' }, 'job-9'), false);
  assert.deepEqual(w.raised(), []);
});

test('a step that is not one of the known kinds is refused', async () => {
  const w = jobMediator({ status: 'running' });
  w.actor.actor = 'app';
  await assert.rejects(
    w.mediator.send(RecordJobProgressCommand, { kidId: KID, jobId: 'job-1', activity: { type: 'rm -rf' } as never }),
  );
});
