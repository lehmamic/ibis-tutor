import assert from 'node:assert/strict';
import { test } from 'node:test';

import { KID, lessonAnswer, lessonWorld, readySheet } from '../../../../../test/fakes/lessons.ts';
import { DecideJobCommand } from '../../jobs/commands/DecideJob.ts';
import { RecordLessonDraftCommand } from '../commands/RecordLessonDraft.ts';
import { RequestLessonCommand } from '../commands/RequestLesson.ts';

async function approvedLesson(w: ReturnType<typeof lessonWorld>, objective = 'Ich kann die Wörter der Familie.') {
  const { jobId } = await w.mediator.send(RequestLessonCommand, {
    kidId: KID,
    token: 't',
    topicId: 'tp-a',
    objective,
    reason: 'neu',
  });
  await w.mediator.send(RecordLessonDraftCommand, { kidId: KID, jobId: jobId!, answer: lessonAnswer() });
  w.actor.parentsOpen = true;
  await w.mediator.send(DecideJobCommand, { kidId: KID, jobId: jobId!, approve: true });
}

test('a ready lesson queues a sheet job that carries the new lesson', async () => {
  const w = lessonWorld();
  await approvedLesson(w);
  const [job] = w.referenceJobs();
  const [lesson] = w.lessons.of(KID);
  assert.equal(job.topicId, 'tp-a');
  assert.deepEqual(job.reference?.lessonIds, [lesson.id]);
  assert.ok(w.logger.entries.some((e) => e.event === 'reference.extended'));
});

test('a second lesson while the sheet job is open starts no second job', async () => {
  const w = lessonWorld();
  await approvedLesson(w);
  await approvedLesson(w, 'Ich kann die Geschwister.');
  assert.equal(w.referenceJobs().length, 1);
});

test('a sheet the parents withdrew is not extended on its own', async () => {
  const w = lessonWorld();
  w.references.files.set(KID, [readySheet({ status: 'withdrawn' })]);
  await approvedLesson(w);
  assert.equal(w.referenceJobs().length, 0);
});
