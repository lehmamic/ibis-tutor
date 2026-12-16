import assert from 'node:assert/strict';
import { test } from 'node:test';

import { KID, lessonWorld, newLesson, referenceAnswer } from '../../../../../test/fakes/lessons.ts';
import { DecideJobCommand } from '../../jobs/commands/DecideJob.ts';
import { RecordReferenceDraftCommand } from '../commands/RecordReferenceDraft.ts';
import { RequestReferenceCommand } from '../commands/RequestReference.ts';

const ready = (id: string) => ({ ...newLesson(id), status: 'ready' as const, progress: { solved: [] } });

async function approveSheet(w: ReturnType<typeof lessonWorld>, jobId: string) {
  await w.mediator.send(RecordReferenceDraftCommand, { kidId: KID, jobId, answer: referenceAnswer() });
  await w.mediator.send(DecideJobCommand, { kidId: KID, jobId, approve: true });
}

test('lessons that got ready while a version was written go into the next version', async () => {
  const w = lessonWorld();
  w.actor.parentsOpen = true;
  w.lessons.files.set(KID, [ready('ls-1')]);
  const { jobId } = await w.mediator.send(RequestReferenceCommand, {
    kidId: KID,
    token: 't',
    topicId: 'tp-a',
    reason: 'neu',
  });
  w.lessons.files.set(KID, [ready('ls-1'), ready('ls-2')]);
  await approveSheet(w, jobId!);
  const next = w.referenceJobs().find((j) => j.id !== jobId);
  assert.deepEqual(next?.reference?.lessonIds, ['ls-2']);
});

test('a version that covers every lesson starts no further job', async () => {
  const w = lessonWorld();
  w.actor.parentsOpen = true;
  w.lessons.files.set(KID, [ready('ls-1')]);
  const { jobId } = await w.mediator.send(RequestReferenceCommand, {
    kidId: KID,
    token: 't',
    topicId: 'tp-a',
    reason: 'neu',
  });
  await approveSheet(w, jobId!);
  assert.equal(w.referenceJobs().length, 1);
  assert.equal(w.references.of(KID)[0].versions.length, 1);
});
