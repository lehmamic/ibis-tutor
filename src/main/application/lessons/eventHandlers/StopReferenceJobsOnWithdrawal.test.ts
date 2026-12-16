import assert from 'node:assert/strict';
import { test } from 'node:test';

import { KID, lessonWorld, readySheet } from '../../../../../test/fakes/lessons.ts';
import { waitingJob } from '../../../../../test/fakes/practice.ts';
import type { Job } from '../../../domain/material/types.ts';
import { WithdrawReferenceCommand } from '../commands/WithdrawReference.ts';

const referenceJob = (id: string, status: Job['status'], noticed?: boolean): Job => ({
  ...waitingJob(id),
  kind: 'reference',
  status,
  topicId: 'tp-a',
  reference: {
    request: { reason: 'neu' },
    lessonIds: [],
    ...(noticed === undefined ? {} : { referenceId: 'rf-1', noticed }),
  },
});

test('a withdrawn sheet stops its open job and needs no notice for any of its versions', async () => {
  const w = lessonWorld();
  w.references.files.set(KID, [readySheet({}, 2)]);
  w.jobs.files.set('job-r1', referenceJob('job-r1', 'approved', false));
  w.jobs.files.set('job-r2', referenceJob('job-r2', 'approved', false));
  w.jobs.files.set('job-w', referenceJob('job-w', 'waiting'));
  w.actor.parentsOpen = true;
  assert.equal(await w.mediator.send(WithdrawReferenceCommand, { kidId: KID, referenceId: 'rf-1' }), true);
  assert.deepEqual(
    ['job-r1', 'job-r2'].map((id) => w.job(id).reference?.noticed),
    [true, true],
  );
  assert.equal(w.job('job-w').status, 'rejected');
});

test('a sheet job still writing when the sheet is withdrawn is cancelled', async () => {
  const w = lessonWorld();
  w.references.files.set(KID, [readySheet()]);
  w.jobs.files.set('job-run', referenceJob('job-run', 'running'));
  w.actor.parentsOpen = true;
  await w.mediator.send(WithdrawReferenceCommand, { kidId: KID, referenceId: 'rf-1' });
  assert.equal(w.job('job-run').status, 'failed');
});
