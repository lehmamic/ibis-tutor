import assert from 'node:assert/strict';
import { test } from 'node:test';

import { jobMediator } from '../../../../../test/fakes/practice.ts';
import { eventText } from '../../../application/conversation/eventText.ts';
import { ApproveJobCommand } from './ApproveJob.ts';

const KID = 'kim';

test('adults approve their own material, by itself: only in the adults mode and only for their profile', async () => {
  const w = jobMediator({ subjectId: '', subject: '', suggestedSubject: 'Geschichte' });
  w.actor.actor = 'app';
  const approve = () => w.mediator.send(ApproveJobCommand, { kidId: KID, jobId: 'job-1' });
  assert.equal(await approve(), false);
  w.mode.adults = true;
  w.mode.adultProfile = 'someone-else';
  assert.equal(await approve(), false);
  assert.equal(w.job().status, 'waiting');
  w.mode.adultProfile = KID;
  assert.equal(await approve(), true);
  assert.deepEqual([w.job().status, w.job().subject], ['approved', 'Geschichte']);
  assert.match(eventText(w.raised()[0])!, /^The learner approved material/);
});

test('a returned worksheet is never approved by itself', async () => {
  const w = jobMediator({ kind: 'worksheet-check' });
  w.actor.actor = 'app';
  w.mode.adults = true;
  w.mode.adultProfile = KID;
  assert.equal(await w.mediator.send(ApproveJobCommand, { kidId: KID, jobId: 'job-1' }), false);
});

test('an old job without a kind but with a file is approved like material', async () => {
  const w = jobMediator({ kind: undefined, file: 'blatt.pdf' });
  w.actor.actor = 'app';
  w.mode.adults = true;
  w.mode.adultProfile = KID;
  assert.equal(await w.mediator.send(ApproveJobCommand, { kidId: KID, jobId: 'job-1' }), true);
  assert.equal(w.job().status, 'approved');
});
