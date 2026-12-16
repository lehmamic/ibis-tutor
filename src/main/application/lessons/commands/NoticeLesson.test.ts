import assert from 'node:assert/strict';
import { test } from 'node:test';

import { KID, lessonAnswer, lessonWorld } from '../../../../../test/fakes/lessons.ts';
import { PARENTS_NEEDED } from '../../behaviors/AuthorizationBehavior.ts';
import { ApproveJobCommand } from '../../jobs/commands/ApproveJob.ts';
import { NoticeLessonCommand } from './NoticeLesson.ts';
import { RecordLessonDraftCommand } from './RecordLessonDraft.ts';
import { RequestLessonCommand } from './RequestLesson.ts';

test('the parents mark a directly shown lesson as seen, once', async () => {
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
  await assert.rejects(w.mediator.send(NoticeLessonCommand, { kidId: KID, jobId: jobId! }), {
    message: PARENTS_NEEDED,
  });
  w.actor.parentsOpen = true;
  assert.equal(await w.mediator.send(NoticeLessonCommand, { kidId: KID, jobId: jobId! }), true);
  assert.equal(w.job(jobId!).lesson?.noticed, true);
  assert.equal(await w.mediator.send(NoticeLessonCommand, { kidId: KID, jobId: jobId! }), false);
});
