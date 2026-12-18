import assert from 'node:assert/strict';
import { test } from 'node:test';

import { KID, lessonWorld } from '../../../../../test/fakes/lessons.ts';
import { feedbackNote, STEP_QUESTION, STEP_WAY } from '../../../../../test/fakes/sheetFeedback.ts';
import { RequestLessonCommand } from '../commands/RequestLesson.ts';
import { GetLessonPromptQuery, NO_LESSON_JOB } from './GetLessonPrompt.ts';

test('the job gets the request, the frame and only the approved sources of the topic', async () => {
  const w = lessonWorld();
  const { jobId } = await w.mediator.send(RequestLessonCommand, {
    kidId: KID,
    token: 't',
    topicId: 'tp-a',
    objective: 'Ich kann die Wörter der Familie.',
    focus: 'la oder le',
    reason: 'Stolperstein',
  });
  const prompt = await w.mediator.send(GetLessonPromptQuery, { kidId: KID, jobId: jobId! });
  assert.equal(prompt.topic, 'tp-a');
  assert.equal(prompt.math, false);
  assert.deepEqual(
    [prompt.objective, prompt.focus, prompt.reason],
    ['Ich kann die Wörter der Familie.', 'la oder le', 'Stolperstein'],
  );
  assert.deepEqual(
    prompt.sources.map((s) => s.materialId),
    ['m-1'],
  );
  assert.deepEqual(prompt.objectives, ['Ich kann die Wörter der Familie.']);
});

test('another job kind gets no lesson prompt', async () => {
  const w = lessonWorld();
  w.jobs.files.set('job-9', { ...w.job('job-m-1'), id: 'job-9' });
  await assert.rejects(w.mediator.send(GetLessonPromptQuery, { kidId: KID, jobId: 'job-9' }), {
    message: NO_LESSON_JOB,
  });
});

test('the prompt carries the way from school and its photos', async () => {
  const w = lessonWorld();
  w.workspace.notes.files.set(KID, [feedbackNote({ topicId: 'tp-a' }, { question: STEP_QUESTION, photo: 'heft.jpg' })]);
  const { jobId } = await w.mediator.send(RequestLessonCommand, {
    kidId: KID,
    token: 't',
    topicId: 'tp-a',
    objective: 'Ich kann die Schrittgrösse bestimmen.',
    reason: 'Stolperstein',
  });
  const prompt = await w.mediator.send(GetLessonPromptQuery, { kidId: KID, jobId: jobId! });
  assert.deepEqual(
    prompt.schoolWays?.map((s) => [s.way, s.question]),
    [[STEP_WAY, STEP_QUESTION]],
  );
  assert.deepEqual(prompt.schoolWayPhotos, ['heft.jpg']);
});
