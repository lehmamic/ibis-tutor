import assert from 'node:assert/strict';
import { test } from 'node:test';

import { jobMediator } from '../../../../../test/fakes/practice.ts';
import type { JobActivity } from '../../../domain/material/jobProgress.ts';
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
  assert.equal(await step({ type: 'skill', name: 'material' }), false);
  assert.deepEqual([w.job().run?.step, w.job().run?.files.map((f) => f.state)], ['reading', ['reading', 'waiting']]);
  assert.equal(await step({ type: 'answer' }, 'job-9'), false);
  assert.deepEqual(w.raised(), []);
});

const EVERY_ACTIVITY: Record<JobActivity['type'], JobActivity> = {
  agent: { type: 'agent', agent: 'antigravity', insteadOf: 'claude' },
  files: { type: 'files', files: ['a.jpg'], pages: 1 },
  read: { type: 'read', file: 'a.jpg' },
  readDone: { type: 'readDone', file: 'a.jpg' },
  readFailed: { type: 'readFailed', file: 'a.jpg' },
  skill: { type: 'skill', name: 'representations' },
  drawing: { type: 'drawing' },
  answer: { type: 'answer' },
};

test('every activity the Claude stream reports passes the check', async () => {
  const w = jobMediator({ status: 'running', attempts: 0 });
  w.actor.actor = 'app';
  await w.mediator.send(StartJobRunCommand, { kidId: KID, jobId: 'job-1' });
  for (const activity of Object.values(EVERY_ACTIVITY))
    await w.mediator.send(RecordJobProgressCommand, { kidId: KID, jobId: 'job-1', activity });
  assert.equal(w.job().run?.step, 'writing');
  assert.deepEqual([w.job().run?.agent, w.job().run?.insteadOf], ['antigravity', 'claude']);
});

test('a step that is not one of the known kinds is refused', async () => {
  const w = jobMediator({ status: 'running' });
  w.actor.actor = 'app';
  await assert.rejects(
    w.mediator.send(RecordJobProgressCommand, { kidId: KID, jobId: 'job-1', activity: { type: 'rm -rf' } as never }),
  );
});
