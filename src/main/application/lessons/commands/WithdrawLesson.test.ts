import assert from 'node:assert/strict';
import { test } from 'node:test';

import { KID, lessonAnswer, lessonWorld } from '../../../../../test/fakes/lessons.ts';
import { PARENTS_NEEDED } from '../../behaviors/AuthorizationBehavior.ts';
import { ApproveJobCommand } from '../../jobs/commands/ApproveJob.ts';
import { RecordLessonDraftCommand } from './RecordLessonDraft.ts';
import { RequestLessonCommand } from './RequestLesson.ts';
import { WithdrawLessonCommand } from './WithdrawLesson.ts';

test('the parents withdraw a lesson the app showed directly; it leaves the inbox and the kid', async () => {
  const w = lessonWorld();
  w.mode.lessonApproval = 'direct';
  const { jobId } = await w.mediator.send(RequestLessonCommand, {
    kidId: KID,
    token: 't',
    topicId: 'tp-a',
    objective: 'Ich kann die Wörter der Familie.',
    reason: 'neu',
  });
  await w.mediator.send(RecordLessonDraftCommand, { kidId: KID, jobId: jobId!, answer: lessonAnswer() });
  await w.mediator.send(ApproveJobCommand, { kidId: KID, jobId: jobId! });
  const lessonId = w.lessons.of(KID)[0].id;
  await assert.rejects(w.mediator.send(WithdrawLessonCommand, { kidId: KID, lessonId }), { message: PARENTS_NEEDED });
  w.actor.parentsOpen = true;
  assert.equal(await w.mediator.send(WithdrawLessonCommand, { kidId: KID, lessonId }), true);
  assert.equal(w.lessons.of(KID)[0].status, 'withdrawn');
  assert.equal(w.job(jobId!).lesson?.noticed, true);
  assert.ok(w.raised().some((e) => e.type === 'LessonWithdrawn'));
  assert.equal(await w.mediator.send(WithdrawLessonCommand, { kidId: KID, lessonId }), false);
});
