import assert from 'node:assert/strict';
import { test } from 'node:test';

import { KID, lessonWorld, readySheet } from '../../../../../test/fakes/lessons.ts';
import { waitingJob } from '../../../../../test/fakes/practice.ts';
import { WithdrawReferenceCommand } from './WithdrawReference.ts';

test('the parents withdraw a sheet; its job needs no more notice', async () => {
  const w = lessonWorld();
  w.references.files.set(KID, [readySheet()]);
  w.jobs.files.set('job-r1', {
    ...waitingJob('job-r1'),
    kind: 'reference',
    status: 'approved',
    reference: { request: { reason: 'neu' }, lessonIds: [], referenceId: 'rf-1', noticed: false },
  });
  await assert.rejects(w.mediator.send(WithdrawReferenceCommand, { kidId: KID, referenceId: 'rf-1' }));
  w.actor.parentsOpen = true;
  assert.equal(await w.mediator.send(WithdrawReferenceCommand, { kidId: KID, referenceId: 'rf-1' }), true);
  assert.equal(w.references.of(KID)[0].status, 'withdrawn');
  assert.equal(w.job('job-r1').reference?.noticed, true);
  assert.ok(w.raised().some((e) => e.type === 'ReferenceWithdrawn'));
  assert.equal(await w.mediator.send(WithdrawReferenceCommand, { kidId: KID, referenceId: 'rf-1' }), false);
});
