import assert from 'node:assert/strict';
import { test } from 'node:test';

import { homeworkJob } from '../../../../../test/fakes/homework.ts';
import { KID, lessonAnswer, lessonWorld } from '../../../../../test/fakes/lessons.ts';
import { NO_QUESTION } from '../../../domain/lessons/cleanLesson.ts';
import { ApproveJobCommand } from '../../jobs/commands/ApproveJob.ts';
import { DecideJobCommand } from '../../jobs/commands/DecideJob.ts';
import { RecordLessonDraftCommand } from './RecordLessonDraft.ts';
import { RequestLessonCommand } from './RequestLesson.ts';

async function written(w: ReturnType<typeof lessonWorld>, answer: Record<string, unknown> = lessonAnswer()) {
  const { jobId } = await w.mediator.send(RequestLessonCommand, {
    kidId: KID,
    token: 't',
    topicId: 'tp-a',
    objective: 'Ich kann die Wörter der Familie.',
    reason: 'neu',
  });
  await w.mediator.send(RecordLessonDraftCommand, { kidId: KID, jobId: jobId!, answer });
  return jobId!;
}

test('a written lesson is cleaned and waits for the parents with its draft', async () => {
  const w = lessonWorld();
  const jobId = await written(w, lessonAnswer({ missing: [{ block: 'Uhr', why: 'Ein Bild der Uhr fehlt.' }] }));
  const job = w.job(jobId);
  assert.equal(job.status, 'waiting');
  assert.equal(job.lesson?.draft?.blocks.length, 4);
  assert.ok(w.logger.entries.some((e) => e.event === 'lesson.missingBlock' && e.fields?.count === 1));
  assert.equal(await w.mediator.send(ApproveJobCommand, { kidId: KID, jobId }), false, 'review is the default');
});

test('a lesson the app cannot keep fails the job with a reason', async () => {
  const w = lessonWorld();
  await assert.rejects(written(w, lessonAnswer({ blocks: [] })), { message: NO_QUESTION });
});

test('the parents approve a lesson: it is ready and needs no further notice', async () => {
  const w = lessonWorld();
  const jobId = await written(w);
  w.actor.parentsOpen = true;
  await w.mediator.send(DecideJobCommand, { kidId: KID, jobId, approve: true });
  const [lesson] = w.lessons.of(KID);
  assert.deepEqual([lesson.status, lesson.by, lesson.topicId], ['ready', 'parents', 'tp-a']);
  assert.deepEqual(w.job(jobId).lesson?.noticed, true);
  assert.equal(w.job(jobId).lesson?.lessonId, lesson.id);
  assert.ok(w.raised().some((e) => e.type === 'LessonReady'));
});

test('an approved lesson keeps the requested objective, even when Claude reworded it', async () => {
  const w = lessonWorld();
  const jobId = await written(w, lessonAnswer({ objective: 'Ich kenne die Familie.' }));
  w.actor.parentsOpen = true;
  await w.mediator.send(DecideJobCommand, { kidId: KID, jobId, approve: true });
  assert.equal(w.lessons.of(KID)[0].objective, 'Ich kann die Wörter der Familie.');
});

test('«Direkt zeigen»: the app takes the lesson over and it stays in the inbox «zur Kenntnis»', async () => {
  const w = lessonWorld();
  w.mode.lessonApproval = 'direct';
  const jobId = await written(w);
  assert.equal(await w.mediator.send(ApproveJobCommand, { kidId: KID, jobId }), true);
  assert.equal(w.lessons.of(KID)[0].by, 'app');
  assert.equal(w.job(jobId).lesson?.noticed, false);
});

test('in the adults mode the own lesson is taken over by the learner', async () => {
  const w = lessonWorld();
  w.mode.adults = true;
  w.mode.adultProfile = KID;
  const jobId = await written(w);
  assert.equal(await w.mediator.send(ApproveJobCommand, { kidId: KID, jobId }), true);
  assert.equal(w.lessons.of(KID)[0].by, 'learner');
  assert.equal(w.job(jobId).lesson?.noticed, true);
});

test('a rejected lesson never becomes ready', async () => {
  const w = lessonWorld();
  const jobId = await written(w);
  w.actor.parentsOpen = true;
  await w.mediator.send(DecideJobCommand, { kidId: KID, jobId, approve: false });
  assert.equal(w.job(jobId).status, 'rejected');
  assert.deepEqual(w.lessons.of(KID), []);
});

test('an example or a question of the open homework is dropped from a lesson', async () => {
  const w = lessonWorld();
  const { blocks } = lessonAnswer() as { blocks: { type: string; question?: unknown[] }[] };
  const asked = blocks.find((b) => b.type === 'question')!;
  w.jobs.files.set('job-hw', homeworkJob(['3.4 + 2.75 =']));
  const jobId = await written(w, lessonAnswer({ blocks: [{ ...asked, question: ['2.75 + 3.4 = ?'] }, ...blocks] }));
  assert.deepEqual([w.job(jobId).lesson?.draft?.blocks.length, w.job(jobId).lesson?.draft?.dropped], [4, 1]);
});
