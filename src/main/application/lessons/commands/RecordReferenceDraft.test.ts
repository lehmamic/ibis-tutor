import assert from 'node:assert/strict';
import { test } from 'node:test';

import { KID, lessonWorld, newLesson, readySheet, referenceAnswer } from '../../../../../test/fakes/lessons.ts';
import { NO_RULE } from '../../../domain/lessons/cleanReference.ts';
import { ApproveJobCommand } from '../../jobs/commands/ApproveJob.ts';
import { DecideJobCommand } from '../../jobs/commands/DecideJob.ts';
import { RecordReferenceDraftCommand } from './RecordReferenceDraft.ts';
import { RequestReferenceCommand } from './RequestReference.ts';

async function written(w: ReturnType<typeof lessonWorld>, answer: Record<string, unknown> = referenceAnswer()) {
  const { jobId } = await w.mediator.send(RequestReferenceCommand, {
    kidId: KID,
    token: 't',
    topicId: 'tp-a',
    reason: 'neu',
  });
  await w.mediator.send(RecordReferenceDraftCommand, { kidId: KID, jobId: jobId!, answer });
  return jobId!;
}

test('a written sheet is cleaned and waits for the parents with its draft', async () => {
  const w = lessonWorld();
  const jobId = await written(w);
  const job = w.job(jobId);
  assert.equal(job.status, 'waiting');
  assert.equal(job.title, 'Die Familie');
  assert.equal(job.reference?.draft?.blocks.length, 2);
  assert.equal(await w.mediator.send(ApproveJobCommand, { kidId: KID, jobId }), false, 'review is the default');
});

test('a sheet without a rule fails the job with a reason', async () => {
  const w = lessonWorld();
  await assert.rejects(written(w, referenceAnswer({ blocks: [] })), { message: NO_RULE });
});

test('the parents approve the first version; a second job adds version 2 and keeps version 1', async () => {
  const w = lessonWorld();
  w.actor.parentsOpen = true;
  const first = await written(w);
  await w.mediator.send(DecideJobCommand, { kidId: KID, jobId: first, approve: true });
  const second = await written(w, referenceAnswer({ title: 'Die Familie, ergänzt' }));
  await w.mediator.send(DecideJobCommand, { kidId: KID, jobId: second, approve: true });
  const [sheet] = w.references.of(KID);
  assert.deepEqual(
    sheet.versions.map((v) => [v.version, v.title, v.by]),
    [
      [1, 'Die Familie', 'parents'],
      [2, 'Die Familie, ergänzt', 'parents'],
    ],
  );
  assert.equal(w.job(second).reference?.referenceId, sheet.id);
  assert.equal(w.job(second).reference?.noticed, true);
  assert.ok(w.raised().some((e) => e.type === 'ReferenceUpdated'));
});

test('«Direkt zeigen»: the app takes the sheet over and it stays in the inbox «zur Kenntnis»', async () => {
  const w = lessonWorld();
  w.mode.lessonApproval = 'direct';
  const jobId = await written(w);
  assert.equal(await w.mediator.send(ApproveJobCommand, { kidId: KID, jobId }), true);
  assert.equal(w.references.of(KID)[0].versions[0].by, 'app');
  assert.equal(w.job(jobId).reference?.noticed, false);
});

test('in the adults mode the own sheet is taken over by the learner', async () => {
  const w = lessonWorld();
  w.mode.adults = true;
  w.mode.adultProfile = KID;
  const jobId = await written(w);
  assert.equal(await w.mediator.send(ApproveJobCommand, { kidId: KID, jobId }), true);
  assert.equal(w.references.of(KID)[0].versions[0].by, 'learner');
});

test('a rejected sheet never becomes ready', async () => {
  const w = lessonWorld();
  w.lessons.files.set(KID, [{ ...newLesson('ls-1'), status: 'ready', progress: { solved: [] } }]);
  const jobId = await written(w);
  w.actor.parentsOpen = true;
  await w.mediator.send(DecideJobCommand, { kidId: KID, jobId, approve: false });
  assert.equal(w.job(jobId).status, 'rejected');
  assert.deepEqual(w.references.of(KID), []);
  assert.equal(w.referenceJobs().length, 1, 'a rejection starts no new job on its own');
});

test('a job from before the withdrawal does not bring the sheet back; only a restart does', async () => {
  const w = lessonWorld();
  w.actor.parentsOpen = true;
  const before = await written(w);
  w.references.files.set(KID, [readySheet({ status: 'withdrawn' })]);
  await w.mediator.send(DecideJobCommand, { kidId: KID, jobId: before, approve: true });
  assert.equal(w.job(before).status, 'rejected');
  assert.equal(w.references.of(KID)[0].status, 'withdrawn');
  const restart = await written(w);
  await w.mediator.send(DecideJobCommand, { kidId: KID, jobId: restart, approve: true });
  const [sheet] = w.references.of(KID);
  assert.deepEqual([sheet.status, sheet.versions.length], ['ready', 2]);
});
